import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useProjectData } from '../../hooks/useProjectData';
import { useAppStore } from '../../store/useAppStore';
import { LIMITS } from '../../lib/constants';

function fixtures() {
  const updateProjectMemory = vi.fn<(id: number, note: string) => Promise<boolean>>().mockResolvedValue(true);
  const db = {
    projects: [{ id: 1 }, { id: 2 }],
    createProject: vi.fn(), deleteProject: vi.fn(), updateProjectMemory,
    getProject: vi.fn(), getRecentSessions: vi.fn(() => []), getMemoryEntries: vi.fn(() => []),
    clearSessionHistory: vi.fn(),
  } as unknown as Parameters<typeof useProjectData>[0];
  return { db, updateProjectMemory };
}

beforeEach(() => {
  vi.useFakeTimers();
  useAppStore.setState({ selectedProject: 1 });
});
afterEach(() => {
  vi.useRealTimers();
});

it('joins a memory write already in flight rather than publishing an older snapshot', async () => {
  const { db, updateProjectMemory } = fixtures();
  let resolve!: (saved: boolean) => void;
  updateProjectMemory.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const hook = renderHook(() => useProjectData(db));
  act(() => hook.result.current.handleSaveMemory('Current note'));
  act(() => vi.advanceTimersByTime(LIMITS.autoSaveIntervalMs));
  let settled = false;
  const snapshot = hook.result.current.flushMemoryForSnapshot(1).then(() => { settled = true; });
  await Promise.resolve();
  expect(settled).toBe(false);
  expect(updateProjectMemory).toHaveBeenCalledTimes(1);
  expect(updateProjectMemory).toHaveBeenCalledWith(1, 'Current note');
  await act(async () => { resolve(true); await snapshot; });
  expect(settled).toBe(true);
  expect(hook.result.current.dirtyMemory).toBe(false);
});

it('does not silently back up old notes when writing pending edits fails, and retries explicitly', async () => {
  const { db, updateProjectMemory } = fixtures();
  updateProjectMemory.mockResolvedValueOnce(false);
  const hook = renderHook(() => useProjectData(db));
  act(() => hook.result.current.handleSaveMemory('Uncommitted note'));
  await act(async () => {
    await expect(hook.result.current.flushMemoryForSnapshot(1)).rejects.toThrow('Pending project notes could not be saved');
  });
  expect(hook.result.current.dirtyMemory).toBe(true);
  await act(() => hook.result.current.flushMemoryForSnapshot(1));
  expect(hook.result.current.dirtyMemory).toBe(false);
  expect(updateProjectMemory).toHaveBeenNthCalledWith(1, 1, 'Uncommitted note');
  expect(updateProjectMemory).toHaveBeenNthCalledWith(2, 1, 'Uncommitted note');
});
