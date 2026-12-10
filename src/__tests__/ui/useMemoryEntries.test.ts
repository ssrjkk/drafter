import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMemoryEntries } from '../../hooks/useMemoryEntries';
import { cloudSync } from '../../lib/cloudSync';
import { useAppStore } from '../../store/useAppStore';

vi.mock('../../lib/cloudSync', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../lib/cloudSync')>(),
  cloudSync: { saveFreshLocalSnapshot: vi.fn(async (read: () => Promise<unknown>) => { await read(); return true; }) },
}));

const mockDb = {
  createMemoryEntry: vi.fn(),
  deleteMemoryEntry: vi.fn(),
  updateMemoryEntry: vi.fn(),
  getMemoryEntries: vi.fn(() => []),
  getProjectBackup: vi.fn(async () => ({ project: { name: 'Test' }, entries: [], history: [] })),
  importProjectSnapshot: vi.fn(async () => 12),
  getSyncSnapshot: vi.fn(async () => ({ projects: [{ id: 1 }, { id: 2 }], memoryEntries: [{ project_id: 2 }] })),
  projects: [{ id: 1, name: 'Test' }],
// eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

describe('useMemoryEntries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds a memory entry', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    await act(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return result.current.handleAddEntry({ project_id: 1, category: 'custom', key: 'k', value: 'v' } as any);
    });
    expect(mockDb.createMemoryEntry).toHaveBeenCalledOnce();
  });

  it('deletes a memory entry', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    await act(() => result.current.handleDeleteEntry(5));
    expect(mockDb.deleteMemoryEntry).toHaveBeenCalledWith(5);
  });

  it('updates a memory entry', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    await act(() => result.current.handleUpdateEntry(1, { value: 'new' }));
    expect(mockDb.updateMemoryEntry).toHaveBeenCalledWith(1, { value: 'new' });
  });

  it('does not add entry when no project selected', async () => {
    const { result } = renderHook(() => useMemoryEntries(null, mockDb));
    await act(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return result.current.handleAddEntry({ project_id: 1, category: 'custom', key: 'k', value: 'v' } as any);
    });
    expect(mockDb.createMemoryEntry).not.toHaveBeenCalled();
  });

  it('handles export', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const exported = await result.current.handleExportProject({ id: 1, name: 'Test' } as any);
    expect(typeof exported).toBe('string');
  });
  it('saves a local snapshot with memory from unselected projects', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    await act(() => result.current.handleSync());
    expect(cloudSync.saveFreshLocalSnapshot).toHaveBeenCalledWith(mockDb.getSyncSnapshot);
    expect(mockDb.getSyncSnapshot).toHaveBeenCalledOnce();
  });

  it('imports a separate project copy, preserving text and ignoring foreign IDs', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    await act(() => result.current.handleImportProject(JSON.stringify({
      project: { id: 1, name: 'Test', memory: 'instructions', description: 'description' },
      memoryEntries: [{ id: 5, project_id: 2, source_task_id: 9, category: 'custom', key: 'k', value: 'v', confidence: 0.6 }],
    })));
    expect(mockDb.importProjectSnapshot).toHaveBeenCalledWith(
      { name: 'Test', description: 'description', memory: 'instructions' },
      [{ category: 'custom', key: 'k', value: 'v', confidence: 0.6 }],
      [],
    );
    expect(useAppStore.getState().selectedProject).toBe(12);
  });

  it('validates all rows before writing anything', async () => {
    const { result } = renderHook(() => useMemoryEntries(1, mockDb));
    await expect(result.current.handleImportProject(JSON.stringify({
      project: { name: 'Test' },
      memoryEntries: [{ category: 'custom', key: 'k', value: 'v' }, { category: 'not-a-category', key: 'k', value: 'v' }],
    }))).rejects.toMatchObject({ code: 'memory' });
    expect(mockDb.importProjectSnapshot).not.toHaveBeenCalled();
  });

});
