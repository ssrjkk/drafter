import { expect, test, vi } from 'vitest';
import { editWorkspace, flushWorkspaces, openWorkspace, workspaceKey } from '../lib/workspaceDrafts';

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
