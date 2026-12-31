/**
 * Memory entries CRUD and project snapshot import/export.
 * @module useMemoryEntries
 */

import { useCallback } from 'react';
import { useAppStore } from '../store/useAppStore';
import { cloudSync } from '../lib/cloudSync';
import { parseProjectBackup, serializeProjectBackup, ProjectBackupError } from '../lib/projectBackup';
import { ErrorService } from '../lib/errorService';
import type { Project } from '../types';
import type { MemoryEntry } from '../types/memory';
import type { useDatabase } from './useDatabase';

type UseDatabaseReturn = ReturnType<typeof useDatabase>;
export function useMemoryEntries(selectedProject: number | null, db: UseDatabaseReturn) {
  const setMemoryEntries = useAppStore((s) => s.setMemoryEntries);
  const setSelectedProject = useAppStore((s) => s.setSelectedProject);
  const {
    createMemoryEntry,
    updateMemoryEntry,
    deleteMemoryEntry,
    getMemoryEntries,
    getSyncSnapshot,
    getProjectBackup,
    importProjectSnapshot,
  } = db;

  const refreshMemory = useCallback((projectId: number) => {
    if (useAppStore.getState().selectedProject === projectId) {
      setMemoryEntries(getMemoryEntries(projectId));
    }
  }, [getMemoryEntries, setMemoryEntries]);

  const handleAddEntry = useCallback(async (entry: Omit<MemoryEntry, 'id' | 'created_at' | 'updated_at'>) => {
    if (!selectedProject || entry.project_id !== selectedProject) return false;
    const id = await createMemoryEntry(entry);
    if (!(id > 0)) return false;
    refreshMemory(selectedProject);
    return true;
  }, [createMemoryEntry, refreshMemory, selectedProject]);

  const handleDeleteEntry = useCallback(async (id: number) => {
    if (selectedProject && await deleteMemoryEntry(id)) refreshMemory(selectedProject);
  }, [deleteMemoryEntry, refreshMemory, selectedProject]);

  const handleUpdateEntry = useCallback(async (id: number, updates: Partial<MemoryEntry>) => {
    if (!selectedProject || !await updateMemoryEntry(id, updates)) return false;
    refreshMemory(selectedProject);
    return true;
  }, [updateMemoryEntry, refreshMemory, selectedProject]);

  // An old cloud setting is never used for this explicitly local action.
  const handleSync = useCallback(() => cloudSync.saveFreshLocalSnapshot(getSyncSnapshot), [getSyncSnapshot]);

  const handleExportProject = useCallback(async (project: Project) => {
    const saved = await getProjectBackup(project.id);
    if (!saved) throw new Error('Project is no longer available.');
    return serializeProjectBackup(saved.project, saved.entries, saved.history);
  }, [getProjectBackup]);

  const handleImportProject = useCallback(async (data: string) => {
    try {
      const parsed = parseProjectBackup(data);
      const projectId = await importProjectSnapshot(parsed.project, parsed.entries, parsed.tasks);
      if (projectId <= 0) return false;
      setSelectedProject(projectId);
      refreshMemory(projectId);
      return true;
    } catch (err) {
      if (err instanceof ProjectBackupError) throw err;
      ErrorService.reportAsync('STORAGE_READ', err, { operation: 'importProject' });
      return false;
    }
  }, [importProjectSnapshot, refreshMemory, setSelectedProject]);

  return { handleAddEntry, handleDeleteEntry, handleUpdateEntry, handleSync, handleExportProject, handleImportProject };
}
