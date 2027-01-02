import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useExecution } from '../hooks/useExecution';
import { useProjectData } from '../hooks/useProjectData';
import { useAppStore } from '../store/useAppStore';
import { CloudSyncService } from '../lib/cloudSync';
import { LIMITS } from '../lib/constants';
import { QaAgent } from '../data/agent/QaAgent';

const mocks = vi.hoisted(() => ({ execute: vi.fn(), abort: vi.fn(), ai: { setProvider: vi.fn() } }));
vi.mock('../presentation', () => ({
  useClaudeApi: () => ({ execute: mocks.execute, abort: mocks.abort }),
  useUseCases: () => ({ aiService: mocks.ai }),
}));

const db = {
  createTask: vi.fn(async () => true), getProject: vi.fn(), projects: [], createProject: vi.fn(), deleteProject: vi.fn(),
  updateProjectMemory: vi.fn(async () => true), getRecentSessions: vi.fn(() => []), getMemoryEntries: vi.fn(() => []),
  clearSessionHistory: vi.fn(async () => true),
} as unknown as Parameters<typeof useProjectData>[0];

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAppStore.setState({
    mode: 'prompt', selectedTask: 'test_plan', apiKey: 'test-key', context: 'Task context',
    selectedProject: 1, isLoading: false, error: null, sessions: [], output: '',
  });
});

it('shows errors returned from the provider in the app store', async () => {
  mocks.execute.mockResolvedValue({ success: false, error: 'Provider unavailable' });
  const hook = renderHook(() => useExecution(1, null, db));
  await act(() => hook.result.current.handleExecute());
  expect(useAppStore.getState().error).toBe('Provider unavailable');
});

it('allows another agent run immediately after Reset', async () => {
  let resolve!: (value: Awaited<ReturnType<QaAgent['run']>>) => void;
  vi.spyOn(QaAgent.prototype, 'run').mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  vi.spyOn(QaAgent.prototype, 'abort').mockImplementationOnce(() => {});
  useAppStore.setState({ mode: 'agent' });
  const hook = renderHook(() => useExecution(1, {} as NonNullable<Parameters<typeof useExecution>[1]>, db));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.handleExecute(); });
  act(() => hook.result.current.handleReset());
  await act(async () => { resolve({ status: 'cancelled', output: '', steps: [], iterations: 0 }); await pending; });
  expect(useAppStore.getState().isLoading).toBe(false);
});

it('keeps results attributed to the task and project that started the run', async () => {
  let resolve!: (value: { success: boolean; output: string }) => void;
  mocks.execute.mockImplementation(() => new Promise(r => { resolve = r; }));
  const hook = renderHook(({ project }) => useExecution(project, null, db), { initialProps: { project: 1 } });
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.handleExecute(); });
  act(() => { useAppStore.setState({ selectedProject: 2, selectedTask: 'bug_report' }); hook.rerender({ project: 2 }); });
  await act(async () => { resolve({ success: true, output: 'Test plan' }); await pending; });
  expect(db.createTask).toHaveBeenCalledWith(expect.objectContaining({ projectId: 1, taskType: 'test_plan' }));
  expect(useAppStore.getState().sessions).toEqual([]);
});

it('saves pending memory edits for both projects after switching rapidly', () => {
  vi.useFakeTimers();
  try {
    const hook = renderHook(() => useProjectData(db));
    act(() => hook.result.current.handleSaveMemory('First'));
    act(() => useAppStore.setState({ selectedProject: 2 }));
    act(() => hook.result.current.handleSaveMemory('Second'));
    act(() => vi.advanceTimersByTime(LIMITS.autoSaveIntervalMs + 1));
    expect(db.updateProjectMemory).toHaveBeenCalledWith(1, 'First');
    expect(db.updateProjectMemory).toHaveBeenCalledWith(2, 'Second');
  } finally { vi.useRealTimers(); }
});

it('does not collapse distinct projects with identical names during sync', async () => {
  const svc = new CloudSyncService({ provider: 'local' });
  const first = { id: 1, name: 'QA', description: 'One', created_at: '2026-01-01', updated_at: '2026-01-01' };
  const second = { ...first, id: 2, description: 'Two' };
  await svc.syncToLocal([first], []);
  await svc.syncToCloud([second], []);
  expect((await svc.syncFromCloud())?.projects).toHaveLength(2);
});

it('uses the chosen non-default model on the first request after startup', async () => {
  const { createUnifiedAiService } = await import('../data/api/UnifiedAiService');
  const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    const service = createUnifiedAiService();
    service.setProvider('groq', 'fake-qa-key', 'chosen-model');
    await service.execute({ systemPrompt: 'system', userMessage: 'Make a test plan' });
    expect(fetchMock).toHaveBeenCalled();
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1].body)).model).toBe('chosen-model');
  } finally { vi.unstubAllGlobals(); }
});

it('clears the store history once persisted history is deleted', async () => {
  useAppStore.setState({ sessions: [{ task_type: 'test_plan', context: 'ordinary test', output: 'test plan', created_at: '2026-01-01' }] });
  const hook = renderHook(() => useProjectData(db));
  useAppStore.setState({ sessions: [{ task_type: 'test_plan', context: 'ordinary test', output: 'test plan', created_at: '2026-01-01' }] });
  await act(() => hook.result.current.handleClearHistory(1));
  expect(db.clearSessionHistory).toHaveBeenCalledWith(1);
  expect(useAppStore.getState().sessions).toEqual([]);
});


it('uses persisted history identity and timestamp immediately after a synthetic task result is saved', async () => {
  mocks.execute.mockResolvedValue({ success: true, output: 'Synthetic result' });
  const stored = { id: 42, task_type: 'test_plan', context: 'Task context', output: 'Synthetic result', created_at: '2027-01-02 12:00:00' };
  vi.mocked(db.getRecentSessions).mockReturnValueOnce([stored]);
  const hook = renderHook(() => useExecution(1, null, db));
  await act(() => hook.result.current.handleExecute());
  expect(db.getRecentSessions).toHaveBeenCalledWith(1, LIMITS.maxSessions);
  expect(useAppStore.getState().sessions).toEqual([stored]);
});
