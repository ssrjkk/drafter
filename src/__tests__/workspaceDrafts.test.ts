import { expect, test, vi } from 'vitest';
import { assignStarterDraft, deleteProjectWorkspaces, editWorkspace, findRecentWorkspace, flushWorkspaces, openWorkspace, rememberWorkspace, workspaceKey } from '../lib/workspaceDrafts';

test('working copies and their original result inputs are scoped to both project and task', () => {
  const alpha = workspaceKey(101, 'test_cases')!;
  const beta = workspaceKey(102, 'test_cases')!;
  const otherTask = workspaceKey(101, 'bug_report')!;
  editWorkspace(alpha, { context: 'Draft A', result: { text: 'Result A', sourceContext: 'Earlier draft A' } });
  editWorkspace(beta, { context: 'Draft B' });
  flushWorkspaces();
  expect(openWorkspace(alpha).copy).toMatchObject({ context: 'Draft A', result: { text: 'Result A', sourceContext: 'Earlier draft A' } });
  expect(openWorkspace(beta).copy).toMatchObject({ context: 'Draft B', result: null });
  expect(openWorkspace(otherTask).copy.context).toBe('');
  expect(workspaceKey(null, 'test_cases')).not.toBe(alpha);
});

test('attachments stay in the current tab and never enter serialized working copies', () => {
  const key = workspaceKey(103, 'screenshot_analysis')!;
  editWorkspace(key, { context: 'fixture', screenshotBase64: 'fixture-image-bytes' });
  flushWorkspaces();
  expect(openWorkspace(key).copy.screenshotBase64).toBe('fixture-image-bytes');
  expect(localStorage.getItem('drafter-working-copy-v1:' + key)).not.toContain('fixture-image-bytes');
});

test('a changed stored version is not overwritten by an older working copy', () => {
  const key = workspaceKey(104, 'test_plan')!;
  editWorkspace(key, { context: 'My local draft' });
  localStorage.setItem('drafter-working-copy-v1:' + key, JSON.stringify({ context: 'Other tab draft', result: null }));
  flushWorkspaces();
  expect(openWorkspace(key)).toMatchObject({ status: 'conflict', copy: { context: 'My local draft' } });
  expect(localStorage.getItem('drafter-working-copy-v1:' + key)).toContain('Other tab draft');
});

test('a storage error keeps the working copy reachable in this tab', () => {
  const key = workspaceKey(105, 'test_plan')!;
  editWorkspace(key, { context: 'Keep this text' });
  const storage = localStorage;
  vi.stubGlobal('localStorage', { getItem: storage.getItem.bind(storage), setItem: () => { throw new Error('Quota'); } });
  try {
    flushWorkspaces();
    expect(openWorkspace(key)).toMatchObject({ status: 'failed', copy: { context: 'Keep this text' } });
  } finally { vi.unstubAllGlobals(); }
});

test('recovers only a working copy with a valid project and task', () => {
  const allowed = workspaceKey(501, 'bug_report');
  editWorkspace(allowed, { context: 'Current project report' });
  editWorkspace(workspaceKey(999, 'unknown_module'), { context: 'Do not reopen an invalid scope' });
  flushWorkspaces();
  rememberWorkspace(999, 'unknown_module');
  expect(findRecentWorkspace([501], ['bug_report'])).toEqual({ projectId: 501, task: 'bug_report' });
});

test('the most recently opened draft wins over recent edits in a different task', () => {
  const a = workspaceKey(502, 'test_plan');
  const b = workspaceKey(502, 'bug_report');
  editWorkspace(a, { context: 'Test plan' });
  editWorkspace(b, { context: 'Bug report' });
  flushWorkspaces();
  rememberWorkspace(502, 'test_plan');
  expect(findRecentWorkspace([502], ['test_plan', 'bug_report'])).toEqual({ projectId: 502, task: 'test_plan' });
});

test('assigns raw input only to an empty task and removes it only after a successful write', () => {
  const starter = workspaceKey(503, null);
  editWorkspace(starter, { context: 'Ordinary description without special formatting' });
  flushWorkspaces();
  assignStarterDraft(503, 'bug_report');
  expect(openWorkspace(workspaceKey(503, 'bug_report')).copy.context).toBe('Ordinary description without special formatting');
  expect(openWorkspace(starter).copy.context).toBe('');

  editWorkspace(starter, { context: 'Second draft' });
  flushWorkspaces();
  assignStarterDraft(503, 'bug_report');
  expect(openWorkspace(workspaceKey(503, 'bug_report')).copy.context).toBe('Ordinary description without special formatting');
  expect(openWorkspace(starter).copy.context).toBe('Second draft');
});


test('removes all project-scoped drafts without touching similarly named or standalone records', () => {
  const project = 901;
  const working = `drafter-working-copy-v1:${project}:test_plan`;
  const keys = [working, `drafter-review-v1:${project}`, `drafter-review-text-v1:${project}`, `drafter-review-mode:${project}`];
  const unrelated = ['drafter-working-copy-v1:9010:test_plan', 'drafter-review-v1:9010', 'drafter-review-text-v1:standalone', 'drafter-review-mode:9010', 'unrelated:901'];
  for (const key of [...keys, ...unrelated]) localStorage.setItem(key, 'fixture');
  localStorage.setItem('drafter-recent-workspace-v1', `${project}:test_plan`);
  expect(deleteProjectWorkspaces(project)).toBe(true);
  for (const key of keys) expect(localStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem('drafter-recent-workspace-v1')).toBeNull();
  for (const key of unrelated) expect(localStorage.getItem(key)).toBe('fixture');
});

test('reports failed draft cleanup while still removing the other owned keys', () => {
  const project = 902;
  const id = `drafter-review-v1:${project}`;
  const plain = `drafter-review-text-v1:${project}`;
  const mode = `drafter-review-mode:${project}`;
  const working = `drafter-working-copy-v1:${project}:test_plan`;
  for (const key of [id, plain, mode, working]) localStorage.setItem(key, 'fixture');
  localStorage.setItem('drafter-recent-workspace-v1', '903:test_plan');
  const remove = localStorage.removeItem.bind(localStorage);
  const spy = vi.spyOn(localStorage, 'removeItem').mockImplementation((key: string) => {
    if (key === id) throw new DOMException('Synthetic storage error', 'SecurityError');
    return remove(key);
  });
  try { expect(deleteProjectWorkspaces(project)).toBe(false); }
  finally { spy.mockRestore(); }
  expect(localStorage.getItem(id)).toBe('fixture');
  for (const key of [plain, mode, working]) expect(localStorage.getItem(key)).toBeNull();
  expect(localStorage.getItem('drafter-recent-workspace-v1')).toBe('903:test_plan');
});


test('does not erase a newer observed recent selection in another project', () => {
  const recent = 'drafter-recent-workspace-v1';
  localStorage.setItem(recent, '904:test_plan');
  const read = localStorage.getItem.bind(localStorage);
  const spy = vi.spyOn(localStorage, 'getItem').mockImplementation((key: string) => {
    const value = read(key);
    if (key === recent && value === '904:test_plan') localStorage.setItem(recent, '905:test_plan');
    return value;
  });
  try { expect(deleteProjectWorkspaces(904)).toBe(true); }
  finally { spy.mockRestore(); }
  expect(localStorage.getItem(recent)).toBe('905:test_plan');
});
