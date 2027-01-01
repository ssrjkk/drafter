/**
 * Project data management hook
 * @module useProjectData
 * @author ssrjkk
 */

import { useEffect, useCallback, useRef, useState } from 'react';
import { useAppStore } from '../store/useAppStore';
import { LIMITS } from '../lib/constants';
import type { useDatabase } from './useDatabase';

type UseDatabaseReturn = ReturnType<typeof useDatabase>;

export function useProjectData(db: UseDatabaseReturn) {
  const setCurrentMemory = useAppStore((s) => s.setCurrentMemory);
  const setSessions = useAppStore((s) => s.setSessions);
  const setMemoryEntries = useAppStore((s) => s.setMemoryEntries);
  const selectedProject = useAppStore((s) => s.selectedProject);
  const setSelectedProject = useAppStore((s) => s.setSelectedProject);
  const handleLoadSession = useAppStore((s) => s.openWorkspaceSession);
  const {
    projects,
    createProject,
    deleteProject,
    updateProjectMemory,
    getProject,
    getRecentSessions,
    clearSessionHistory,
    externalRevision,
    getMemoryEntries,
  } = db;

  const [dirtyMemory, setDirtyMemory] = useState(false);
  const drafts = useRef(new Map<number, {
    memory: string;
    timer: ReturnType<typeof setTimeout> | null;
    pending?: Promise<boolean>;
  }>());
  const selectedProjectRef = useRef(selectedProject);
  selectedProjectRef.current = selectedProject;

  const flushMemory = useCallback((id: number, retry = false): Promise<boolean> => {
    const draft = drafts.current.get(id);
    if (!draft) return Promise.resolve(true);
    if (draft.pending) return draft.pending;
    if (draft.timer === null && !retry) return Promise.resolve(false);
    if (draft.timer !== null) clearTimeout(draft.timer);
    draft.timer = null;
    const pending = updateProjectMemory(id, draft.memory).then(saved => {
      if (saved && drafts.current.get(id) === draft) {
        drafts.current.delete(id);
        setDirtyMemory(drafts.current.size > 0);
      }
      return saved;
    }).finally(() => { draft.pending = undefined; });
    draft.pending = pending;
    return pending;
  }, [updateProjectMemory]);

  // A requested snapshot must not report success with an older saved note
  // merely because the current editor is still waiting for its debounce.
  const flushMemoryForSnapshot = useCallback(async (projectId?: number) => {
    const ids = projectId === undefined ? projects.map(project => project.id) : [projectId];
    const saved = await Promise.all(ids.map(id => flushMemory(id, true)));
    if (!saved.every(Boolean)) throw new Error('Pending project notes could not be saved.');
  }, [flushMemory, projects]);

  useEffect(() => {
    if (selectedProject) {
      setCurrentMemory(drafts.current.get(selectedProject)?.memory ?? getProject(selectedProject)?.memory ?? '');
    } else {
      setCurrentMemory('');
    }
    return () => { if (selectedProject) flushMemory(selectedProject); };
  }, [selectedProject, getProject, setCurrentMemory, flushMemory, externalRevision]);

  useEffect(() => {
    setSessions(selectedProject ? getRecentSessions(selectedProject, LIMITS.maxSessions) : []);
  }, [selectedProject, getRecentSessions, setSessions, externalRevision]);

  useEffect(() => {
    setMemoryEntries(selectedProject ? getMemoryEntries(selectedProject) : []);
  }, [selectedProject, getMemoryEntries, setMemoryEntries, externalRevision]);

  useEffect(() => {
    const flush = () => {
      for (const id of drafts.current.keys()) flushMemory(id);
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [flushMemory]);

  const handleSaveMemory = useCallback((memory: string) => {
    const id = selectedProjectRef.current;
    if (!id) return;
    setCurrentMemory(memory);
    setDirtyMemory(true);
    const previous = drafts.current.get(id);
    if (previous?.timer != null) clearTimeout(previous.timer);
    drafts.current.set(id, {
      memory,
      timer: setTimeout(() => flushMemory(id), LIMITS.autoSaveIntervalMs),
    });
  }, [flushMemory, setCurrentMemory]);

  const handleCreateProject = useCallback(async (name: string) => {
    const id = await createProject(name);
    if (id > 0) setSelectedProject(id);
    return id > 0;
  }, [createProject, setSelectedProject]);

  const handleClearHistory = useCallback(async (id: number) => {
    const saved = await clearSessionHistory(id);
    if (saved && useAppStore.getState().selectedProject === id) {
      setSessions(getRecentSessions(id, LIMITS.maxSessions));
      setMemoryEntries(getMemoryEntries(id));
    }
  }, [clearSessionHistory, getMemoryEntries, getRecentSessions, setMemoryEntries, setSessions]);

  return {
    projects,
    selectedProject,
    createProject,
    deleteProject,
    handleSaveMemory,
    flushMemoryForSnapshot,
    handleCreateProject,
    handleLoadSession,
    handleClearHistory,
    dirtyMemory,
  };
}
