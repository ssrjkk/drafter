/**
 * Zustand application state store
 * @module useAppStore
 * @author ssrjkk
 */

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { LIMITS, PROTOTYPE_POLLUTION_KEYS } from '../lib/constants';
import type { MemoryEntry } from '../types/memory';
import type { AgentStep } from '../data/agent/types';
import type { Session } from '../domain/entities/Session';
import { getDefaultModelForProvider, getSelectableProviders, type AiProvider } from '../data/api/types';
import { assignStarterDraft, editWorkspace, findRecentWorkspace, flushWorkspaces, openWorkspace, rememberWorkspace, workspaceKey, type DraftResult, type DraftSaveStatus } from '../lib/workspaceDrafts';

interface AppState {
  selectedTask: string | null;
  restoreRecentWorkspace: (projectIds: readonly number[], taskIds: readonly string[]) => void;
  setSelectedTask: (task: string | null) => void;

  context: string;
  setContext: (context: string) => void;

  output: string;
  outputSource: string | null;
  draftSaveStatus: DraftSaveStatus;
  storeWorkspaceResult: (project: number | null, task: string, result: DraftResult) => void;
  restoreWorkspaceResult: () => void;
  openWorkspaceSession: (session: Pick<Session, 'task_type' | 'context' | 'output'>) => void;
  setOutput: (output: string | ((prev: string) => string)) => void;

  screenshotBase64: string | null;
  setScreenshotBase64: (screenshot: string | null) => void;

  selectedProject: number | null;
  setSelectedProject: (id: number | null) => void;

  currentMemory: string;
  setCurrentMemory: (memory: string) => void;

  memoryEntries: MemoryEntry[];
  setMemoryEntries: (entries: MemoryEntry[]) => void;
  addMemoryEntry: (entry: MemoryEntry) => void;
  removeMemoryEntry: (id: number) => void;
  updateMemoryEntry: (id: number, updates: Partial<MemoryEntry>) => void;

  sessions: Session[];
  setSessions: (sessions: Session[]) => void;
  addSession: (session: Session) => void;

  showApiKeyInput: boolean;
  setShowApiKeyInput: (show: boolean) => void;

  runWorkspaceKey: string | null;
  isLoading: boolean;
  setIsLoading: (loading: boolean) => void;

  error: string | null;
  setError: (error: string | null) => void;

  apiKey: string;
  apiKeys: Partial<Record<AiProvider, string>>;
  setProviderKey: (provider: AiProvider, key: string) => void;

  apiKeyValid: boolean;
  setApiKeyValid: (valid: boolean) => void;

  provider: AiProvider;
  setProvider: (provider: AiProvider) => void;

  model: string;
  setModel: (model: string) => void;

  agentSteps: AgentStep[];
  setAgentSteps: (steps: AgentStep[] | ((prev: AgentStep[]) => AgentStep[])) => void;
  addAgentStep: (step: AgentStep) => void;

  mode: 'prompt' | 'agent';
  setMode: (mode: 'prompt' | 'agent') => void;

  codebaseLoaded: boolean;
  setCodebaseLoaded: (loaded: boolean) => void;

  resetTask: () => void;
}

function workspaceSelection(project: number | null, task: string | null) {
  const { copy, status } = openWorkspace(workspaceKey(project, task));
  return {
    selectedTask: task, selectedProject: project, context: copy.context,
    output: copy.result?.text ?? '', outputSource: copy.result?.sourceContext ?? null,
    screenshotBase64: copy.screenshotBase64, draftSaveStatus: status,
    agentSteps: [], error: null,
  };
}

export const useAppStore = create<AppState>()(
  immer((set, get) => ({
    selectedTask: null,
    restoreRecentWorkspace: (ids, tasks) => {
      const last = findRecentWorkspace(ids, tasks);
      set(workspaceSelection(last?.projectId ?? null, last?.task ?? null));
    },
    setSelectedTask: (task) => {
      const state = get();
      if (task === state.selectedTask) return;
      flushWorkspaces();
      if (state.selectedTask === null && task) assignStarterDraft(state.selectedProject, task);
      set(workspaceSelection(state.selectedProject, task));
      rememberWorkspace(state.selectedProject, task);
    },

    context: '',
    setContext: (context) => {
      const state = get();
      if (context === state.context) return;
      const key = workspaceKey(state.selectedProject, state.selectedTask);
      rememberWorkspace(state.selectedProject, state.selectedTask);
      set({ context, ...(key ? { draftSaveStatus: editWorkspace(key, { context }) } : {}) });
    },

    output: '',
    outputSource: null,
    draftSaveStatus: 'idle',
    storeWorkspaceResult: (project, task, result) => {
      const key = workspaceKey(project, task)!;
      const status = editWorkspace(key, { result });
      if (workspaceKey(get().selectedProject, get().selectedTask) === key) {
        rememberWorkspace(project, task);
        set({ output: result.text, outputSource: result.sourceContext, draftSaveStatus: status });
      }
    },
    restoreWorkspaceResult: () => {
      const state = get();
      const { copy } = openWorkspace(workspaceKey(state.selectedProject, state.selectedTask));
      set({ output: copy.result?.text ?? '', outputSource: copy.result?.sourceContext ?? null });
    },
    openWorkspaceSession: (session) => {
      const state = get();
      flushWorkspaces();
      const key = workspaceKey(state.selectedProject, session.task_type)!;
      const result = { text: session.output, sourceContext: session.context };
      const status = editWorkspace(key, { context: session.context, result, screenshotBase64: null });
      rememberWorkspace(state.selectedProject, session.task_type);
      set({ selectedTask: session.task_type, context: session.context, output: session.output,
        outputSource: session.context, draftSaveStatus: status, screenshotBase64: null, agentSteps: [], error: null });
    },
    setOutput: (output) => set((state) => {
      state.output = typeof output === 'function' ? output(state.output) : output;
    }),

    screenshotBase64: null,
    setScreenshotBase64: (screenshot) => {
      const state = get();
      const key = workspaceKey(state.selectedProject, state.selectedTask);
      if (key) editWorkspace(key, { screenshotBase64: screenshot });
      set({ screenshotBase64: screenshot });
    },

    selectedProject: null,
    setSelectedProject: (id) => {
      const state = get();
      if (id === state.selectedProject) return;
      flushWorkspaces();
      set(workspaceSelection(id, state.selectedTask));
      rememberWorkspace(id, state.selectedTask);
    },

    currentMemory: '',
    setCurrentMemory: (memory) => set((state) => { state.currentMemory = memory; }),

    memoryEntries: [],
    setMemoryEntries: (entries) => set((state) => { state.memoryEntries = entries; }),
    addMemoryEntry: (entry) => set((state) => { state.memoryEntries.push(entry); }),
    removeMemoryEntry: (id) => set((state) => {
      state.memoryEntries = state.memoryEntries.filter((e: MemoryEntry) => e.id !== id);
    }),
    updateMemoryEntry: (id, updates) => set((state) => {
      const entry = state.memoryEntries.find((e: MemoryEntry) => e.id === id);
      if (entry) {
        const safe = Object.keys(updates).reduce((acc, k) => {
          if (!PROTOTYPE_POLLUTION_KEYS.has(k)) acc[k] = (updates as Record<string, unknown>)[k];
          return acc;
        }, {} as Record<string, unknown>);
        Object.assign(entry, safe);
      }
    }),

    sessions: [],
    setSessions: (sessions) => set((state) => { state.sessions = sessions; }),
    addSession: (session) => set((state) => {
      state.sessions.unshift(session);
      if (state.sessions.length > LIMITS.maxSessions) state.sessions.length = LIMITS.maxSessions;
    }),

    showApiKeyInput: false,
    setShowApiKeyInput: (show) => set((state) => { state.showApiKeyInput = show; }),

    runWorkspaceKey: null,
    isLoading: false,
    setIsLoading: (loading) => set((state) => { state.isLoading = loading; }),

    error: null,
    setError: (error) => set((state) => { state.error = error; }),

    apiKey: '',
    apiKeys: {},
    setProviderKey: (provider, key) => set((state) => {
      if (key) state.apiKeys[provider] = key;
      else delete state.apiKeys[provider];
      if (state.provider === provider) {
        state.apiKey = key;
        state.apiKeyValid = !!key;
      }
    }),

    apiKeyValid: false,
    setApiKeyValid: (valid) => set((state) => { state.apiKeyValid = valid; }),

    provider: 'claude',
    setProvider: (provider) => set((state) => {
      if (!getSelectableProviders().includes(provider)) return;
      if (state.provider !== provider) state.model = getDefaultModelForProvider(provider).id;
      state.provider = provider;
      state.apiKey = state.apiKeys[provider] ?? '';
      state.apiKeyValid = !!state.apiKey;
    }),

    model: getDefaultModelForProvider('claude').id,
    setModel: (model) => set((state) => { state.model = model; }),

    agentSteps: [],
    setAgentSteps: (steps) => set((state) => {
      state.agentSteps = typeof steps === 'function' ? steps(state.agentSteps) : steps;
    }),
    addAgentStep: (step) => set((state) => {
      state.agentSteps.push(step);
      if (state.agentSteps.length > LIMITS.maxAgentSteps) {
        state.agentSteps = state.agentSteps.slice(-LIMITS.maxAgentSteps);
      }
    }),

    mode: 'prompt',
    setMode: (mode) => set((state) => { state.mode = mode; }),

    codebaseLoaded: false,
    setCodebaseLoaded: (loaded) => set((state) => { state.codebaseLoaded = loaded; }),

    resetTask: () => {
      const state = get();
      const key = workspaceKey(state.selectedProject, state.selectedTask);
      const draftSaveStatus = key ? editWorkspace(key, { context: '', result: null, screenshotBase64: null }) : 'idle';
      set({ context: '', output: '', outputSource: null, screenshotBase64: null, error: null, agentSteps: [], draftSaveStatus });
    },
  }))
);
