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
  const setSelectedTask = useAppStore((s) => s.setSelectedTask);
  const setContext = useAppStore((s) => s.setContext);
  const setOutput = useAppStore((s) => s.setOutput);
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
  const drafts = useRef(new Map<number, { memory: string; timer: ReturnType<typeof setTimeout> | null }>());
  const selectedProjectRef = useRef(selectedProject);
  selectedProjectRef.current = selectedProject;

  const flushMemory = useCallback((id: number) => {
    const draft = drafts.current.get(id);
    if (!draft || draft.timer === null) return;
    clearTimeout(draft.timer);
    draft.timer = null;
    void updateProjectMemory(id, draft.memory).then(saved => {
      if (saved && drafts.current.get(id) === draft) {
        drafts.current.delete(id);
        setDirtyMemory(drafts.current.size > 0);
      }
    });
  }, [updateProjectMemory]);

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

  const handleLoadSession = useCallback(
    (session: { task_type: string; context: string; output: string }) => {
      setSelectedTask(session.task_type);
      setContext(session.context);
      setOutput(session.output);
    },
    [setSelectedTask, setContext, setOutput],
  );

  return {
    projects,
    selectedProject,
    createProject,
    deleteProject,
    handleSaveMemory,
    handleCreateProject,
    handleLoadSession,
    handleClearHistory,
    dirtyMemory,
  };
}
