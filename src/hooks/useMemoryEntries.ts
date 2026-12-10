/**
 * Memory entries CRUD and project snapshot import/export.
 * @module useMemoryEntries
 */

import { useCallback } from 'react';
import { useAppStore } from '../store/useAppStore';
import { cloudSync, MAX_IMPORT_BYTES, MAX_IMPORT_ENTRIES } from '../lib/cloudSync';
import { ErrorService } from '../lib/errorService';
import { isMemoryCategory } from '../lib/memory';
import { ProjectSchema } from '../lib/validation';
import { SECURITY_CONFIG } from '../config';
import type { Project } from '../types';
import type { MemoryEntry } from '../types/memory';
import type { useDatabase } from './useDatabase';

type UseDatabaseReturn = ReturnType<typeof useDatabase>;
type ImportedProject = Pick<Project, 'name' | 'description' | 'memory'>;
type ImportedEntry = Pick<MemoryEntry, 'category' | 'key' | 'value' | 'confidence'>;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function parseProjectCopy(data: string): { project: ImportedProject; entries: ImportedEntry[] } | null {
  if (!data || new TextEncoder().encode(data).byteLength > MAX_IMPORT_BYTES) return null;
  const payload = record(JSON.parse(data));
  const project = record(payload?.project);
  if (!ProjectSchema.validate(project).success || typeof project?.name !== 'string') return null;
  const { name, description, memory } = project;
  if (description != null && (typeof description !== 'string' || description.length > SECURITY_CONFIG.maxInputLength)) return null;
  if (memory != null && (typeof memory !== 'string' || memory.length > SECURITY_CONFIG.maxMemoryLength)) return null;
  const rawEntries = payload?.memoryEntries ?? [];
  if (!Array.isArray(rawEntries) || rawEntries.length > MAX_IMPORT_ENTRIES) return null;
  const entries: ImportedEntry[] = [];
  for (const raw of rawEntries) {
    const entry = record(raw);
    if (!entry) return null;
    const { key, value, category, confidence } = entry;
    if (typeof key !== 'string' || key.length > SECURITY_CONFIG.maxInputLength
        || typeof value !== 'string' || !value.trim() || value.length > SECURITY_CONFIG.maxInputLength
        || typeof category !== 'string' || !isMemoryCategory(category)
        || (confidence !== undefined && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1))) {
      return null;
    }
    // IDs and source_task_id refer to the sender's database, not this one.
    entries.push({ category, key, value, confidence: confidence ?? 0.8 });
  }
  return { project: { name: name.trim(), description: description ?? '', memory: memory ?? '' }, entries };
}

export function useMemoryEntries(selectedProject: number | null, db: UseDatabaseReturn) {
  const setMemoryEntries = useAppStore((s) => s.setMemoryEntries);
  const setSelectedProject = useAppStore((s) => s.setSelectedProject);
  const {
    createMemoryEntry,
    updateMemoryEntry,
    deleteMemoryEntry,
    getMemoryEntries,
    getSyncSnapshot,
    importProjectSnapshot,
  } = db;

  const refreshMemory = useCallback((projectId: number) => {
    if (useAppStore.getState().selectedProject === projectId) {
      setMemoryEntries(getMemoryEntries(projectId));
    }
  }, [getMemoryEntries, setMemoryEntries]);

  const handleAddEntry = useCallback(async (entry: Omit<MemoryEntry, 'id' | 'created_at' | 'updated_at'>) => {
    if (selectedProject && (await createMemoryEntry({ ...entry, project_id: selectedProject })) > 0) {
      refreshMemory(selectedProject);
    }
  }, [createMemoryEntry, refreshMemory, selectedProject]);

  const handleDeleteEntry = useCallback(async (id: number) => {
    if (selectedProject && await deleteMemoryEntry(id)) refreshMemory(selectedProject);
  }, [deleteMemoryEntry, refreshMemory, selectedProject]);

  const handleUpdateEntry = useCallback(async (id: number, updates: Partial<MemoryEntry>) => {
    if (selectedProject && await updateMemoryEntry(id, updates)) refreshMemory(selectedProject);
  }, [updateMemoryEntry, refreshMemory, selectedProject]);

  // An old cloud setting is never used for this explicitly local action.
  const handleSync = useCallback(() => cloudSync.saveFreshLocalSnapshot(getSyncSnapshot), [getSyncSnapshot]);

  const handleExportProject = useCallback((project: Project) =>
    JSON.stringify({ project, memoryEntries: getMemoryEntries(project.id) }, null, 2), [getMemoryEntries]);

  const handleImportProject = useCallback(async (data: string) => {
    try {
      const parsed = parseProjectCopy(data);
      if (!parsed) return false;
      const projectId = await importProjectSnapshot(parsed.project, parsed.entries);
      if (projectId <= 0) return false;
      setSelectedProject(projectId);
      refreshMemory(projectId);
      return true;
    } catch (err) {
      ErrorService.reportAsync('STORAGE_READ', err, { operation: 'importProject' });
      return false;
    }
  }, [importProjectSnapshot, refreshMemory, setSelectedProject]);

  return { handleAddEntry, handleDeleteEntry, handleUpdateEntry, handleSync, handleExportProject, handleImportProject };
}
