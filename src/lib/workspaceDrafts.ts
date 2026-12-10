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
  timer?: ReturnType<typeof setTimeout>;
}

const KEY_PREFIX = 'drafter-working-copy-v1:';
const MAX_RECORD_LENGTH = 512_000;
const entries = new Map<string, DraftEntry>();
const listeners = new Set<(key: string, status: DraftSaveStatus) => void>();

export function workspaceKey(project: number | null, task: string | null): string | null {
  return task ? `${project ?? 'personal'}:${task}` : null;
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
    return { base, copy: { context: raw.context, result, screenshotBase64: null }, status: 'saved' };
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
    const next = JSON.stringify({ context: draft.copy.context, result: draft.copy.result });
    if (next.length > MAX_RECORD_LENGTH) throw new Error('Working copy too large');
    const stored = localStorage.getItem(fullKey);
    if (stored !== draft.base && stored !== next) {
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
  try {
    const storedPrefix = KEY_PREFIX + prefix;
    localStorage.removeItem(`drafter-review-v1:${project}`);
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key?.startsWith(storedPrefix)) localStorage.removeItem(key);
    }
    return true;
  } catch { return false; }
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
