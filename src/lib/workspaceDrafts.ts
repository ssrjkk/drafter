/** Working copies are separate from completed project history and API credentials. */
export type DraftSaveStatus = 'idle' | 'pending' | 'saved' | 'failed' | 'conflict';

export interface DraftResult {
  text: string;
  sourceContext: string;
}

interface WorkingCopy {
  context: string;
  result: DraftResult | null;
  // Attachments stay in memory and are never written into browser storage.
  screenshotBase64: string | null;
}

interface DraftEntry {
  copy: WorkingCopy;
  base: string | null;
  status: DraftSaveStatus;
  updatedAt?: number;
  timer?: ReturnType<typeof setTimeout>;
}

const KEY_PREFIX = 'drafter-working-copy-v1:';
const RECENT_KEY = 'drafter-recent-workspace-v1';
const MAX_RECORD_LENGTH = 512_000;
const entries = new Map<string, DraftEntry>();
const listeners = new Set<(key: string, status: DraftSaveStatus) => void>();

const STARTER = 'unassigned';

export function workspaceKey(project: number | null, task: string | null): string {
  return `${project ?? 'personal'}:${task ?? STARTER}`;
}

const emptyCopy = (): WorkingCopy => ({ context: '', result: null, screenshotBase64: null });

function read(key: string): DraftEntry {
  try {
    const base = localStorage.getItem(KEY_PREFIX + key);
    if (base === null) return { base, copy: emptyCopy(), status: 'idle' };
    if (base.length > MAX_RECORD_LENGTH) return { base, copy: emptyCopy(), status: 'failed' };
    const raw: unknown = JSON.parse(base);
    if (!raw || typeof raw !== 'object' || !('context' in raw) || typeof raw.context !== 'string') {
      return { base, copy: emptyCopy(), status: 'failed' };
    }
    let result: DraftResult | null = null;
    if ('result' in raw && raw.result && typeof raw.result === 'object'
        && 'text' in raw.result && typeof raw.result.text === 'string'
        && 'sourceContext' in raw.result && typeof raw.result.sourceContext === 'string') {
      result = { text: raw.result.text, sourceContext: raw.result.sourceContext };
    }
    const updatedAt = 'updatedAt' in raw && typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt : undefined;
    return { base, copy: { context: raw.context, result, screenshotBase64: null }, status: 'saved', updatedAt };
  } catch {
    return { base: null, copy: emptyCopy(), status: 'failed' };
  }
}

function entry(key: string): DraftEntry {
  const existing = entries.get(key);
  if (existing) return existing;
  const loaded = read(key);
  entries.set(key, loaded);
  return loaded;
}

export function openWorkspace(key: string | null): { copy: WorkingCopy; status: DraftSaveStatus } {
  if (!key) return { copy: emptyCopy(), status: 'idle' };
  const existing = entry(key);
  if (existing.status === 'idle' || existing.status === 'saved') {
    const latest = read(key);
    if (latest.base !== existing.base && latest.status !== 'failed') {
      latest.copy.screenshotBase64 = existing.copy.screenshotBase64;
      entries.set(key, latest);
      return latest;
    }
  }
  return existing;
}

export function editWorkspace(key: string, change: Partial<WorkingCopy>): DraftSaveStatus {
  const draft = entry(key);
  draft.copy = { ...draft.copy, ...change };
  if (!('context' in change || 'result' in change)) return draft.status;
  if (draft.timer) clearTimeout(draft.timer);
  draft.status = 'pending';
  draft.timer = setTimeout(() => flushWorkspace(key), 220);
  return draft.status;
}

function flushWorkspace(key: string): void {
  const draft = entries.get(key);
  if (!draft?.timer) return;
  clearTimeout(draft.timer);
  draft.timer = undefined;
  try {
    const fullKey = KEY_PREFIX + key;
    const next = JSON.stringify({ context: draft.copy.context, result: draft.copy.result, updatedAt: Date.now() });
    if (next.length > MAX_RECORD_LENGTH) throw new Error('Working copy too large');
    const stored = localStorage.getItem(fullKey);
    if (stored !== draft.base) {
      draft.status = 'conflict';
    } else {
      localStorage.setItem(fullKey, next);
      draft.base = next;
      draft.status = 'saved';
    }
  } catch {
    draft.status = 'failed';
  }
  listeners.forEach(listener => listener(key, draft.status));
}

/** Write the destination before clearing the starter; never replace an existing draft. */
export function assignStarterDraft(project: number | null, task: string): void {
  const from = workspaceKey(project, null);
  const to = workspaceKey(project, task);
  const starter = openWorkspace(from);
  const target = openWorkspace(to);
  if (!starter.copy.context.trim() || target.copy.context || target.copy.result || target.copy.screenshotBase64
      || target.status === 'failed' || target.status === 'conflict') return;
  editWorkspace(to, { context: starter.copy.context });
  flushWorkspace(to);
  if (openWorkspace(to).status !== 'saved' || starter.status !== 'saved') return;
  editWorkspace(from, { context: '' });
  flushWorkspace(from);
}

export function rememberWorkspace(projectId: number | null, task: string | null): void {
  try {
    const key = workspaceKey(projectId, task);
    if (localStorage.getItem(RECENT_KEY) !== key) localStorage.setItem(RECENT_KEY, key);
  } catch { /* the working copy has its own save status */ }
}

export function findRecentWorkspace(
  knownProjects: readonly number[],
  knownTasks: readonly string[],
): { projectId: number | null; task: string | null } | null {
  const candidates: Array<{ projectId: number | null; task: string | null; time: number }> = [];
  const validProjects = new Set(knownProjects);
  const validTasks = new Set(knownTasks);
  try {
    const lastOpened = localStorage.getItem(RECENT_KEY);
    for (let i = 0; i < localStorage.length; i++) {
      const rawKey = localStorage.key(i);
      if (!rawKey?.startsWith(KEY_PREFIX)) continue;
      const key = rawKey.slice(KEY_PREFIX.length);
      const [project, type] = key.split(':');
      if (!type || (type !== STARTER && !validTasks.has(type))) continue;
      if (project !== 'personal' && (!project || !/^[1-9]\d*$/.test(project) || !validProjects.has(Number(project)))) continue;
      const task = type === STARTER ? null : type;
      const projectId = project === 'personal' ? null : Number(project);
      if (workspaceKey(projectId, task) !== key) continue;
      const item = read(key);
      if (item.status !== 'saved' || (!item.copy.context.trim() && !item.copy.result?.text.trim())) continue;
      if (key === lastOpened) return { projectId, task };
      candidates.push({ projectId, task, time: item.updatedAt ?? 0 });
    }
  } catch { return null; }
  candidates.sort((a, b) => b.time - a.time);
  const latest = candidates[0];
  // Old working copies had no timestamps; don't guess which of several was last.
  return latest && latest.time !== candidates[1]?.time ? { projectId: latest.projectId, task: latest.task } : null;
}

export function flushWorkspaces(): void {
  entries.forEach((_value, key) => flushWorkspace(key));
}

export function deleteProjectWorkspaces(project: number): boolean {
  const prefix = `${project}:`;
  for (const [key, draft] of entries) {
    if (!key.startsWith(prefix)) continue;
    if (draft.timer) clearTimeout(draft.timer);
    entries.delete(key);
  }
  let cleaned = true;
  const remove = (key: string) => {
    try {
      localStorage.removeItem(key);
      if (localStorage.getItem(key) !== null) cleaned = false;
    } catch { cleaned = false; }
  };
  // Both independent requirements modes and their project-only preference
  // belong to this project, not to the standalone review or another project.
  for (const key of [`drafter-review-v1:${project}`, `drafter-review-text-v1:${project}`, `drafter-review-mode:${project}`]) {
    remove(key);
  }
  const storedPrefix = KEY_PREFIX + prefix;
  const workingKeys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(storedPrefix)) workingKeys.push(key);
    }
  } catch { cleaned = false; }
  // A failure removing one key must not skip the other known project data.
  for (const key of workingKeys) remove(key);
  try {
    const recent = localStorage.getItem(RECENT_KEY);
    // The global recent pointer is shared. Re-read before clearing so a newer
    // observed selection in another project is retained.
    if (recent?.startsWith(prefix) && localStorage.getItem(RECENT_KEY) === recent) {
      localStorage.removeItem(RECENT_KEY);
      if (localStorage.getItem(RECENT_KEY)?.startsWith(prefix)) cleaned = false;
    }
  } catch { cleaned = false; }
  return cleaned;
}

export function subscribeToDraftStorage(listener: (key: string, status: DraftSaveStatus) => void): () => void {
  listeners.add(listener);
  const flushWhenHidden = () => { if (document.visibilityState === 'hidden') flushWorkspaces(); };
  window.addEventListener('pagehide', flushWorkspaces);
  document.addEventListener('visibilitychange', flushWhenHidden);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('pagehide', flushWorkspaces);
    document.removeEventListener('visibilitychange', flushWhenHidden);
    flushWorkspaces();
  };
}
