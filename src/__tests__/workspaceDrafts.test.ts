import { expect, test, vi } from 'vitest';
import { assignStarterDraft, editWorkspace, findRecentWorkspace, flushWorkspaces, openWorkspace, rememberWorkspace, workspaceKey } from '../lib/workspaceDrafts';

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
