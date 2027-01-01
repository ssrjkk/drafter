/**
 * Main application content orchestrator
 * @module AppContent
 * @author ssrjkk
 */

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sidebar } from './Sidebar';
import { MainContent } from './MainContent';
import { Onboarding } from '../modals/Onboarding';
import { useToast } from '../ui';
import { t } from '../../lib/i18n';
import { deleteProjectWorkspaces, subscribeToDraftStorage, workspaceKey } from '../../lib/workspaceDrafts';
import { MainLayout } from '../layout/MainLayout';
import { useKeyboardShortcuts } from '../../hooks';
import { useDatabase } from '../../hooks/useDatabase';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useProjectData } from '../../hooks/useProjectData';
import { useExecution } from '../../hooks/useExecution';
import { useCodebase } from '../../hooks/useCodebase';
import { useMemoryEntries } from '../../hooks/useMemoryEntries';
import { copyToClipboard } from '../../lib';
import { SECURITY_CONFIG, TASK_TYPES } from '../../config';
import { useAppStore } from '../../store/useAppStore';

type UseDatabaseReturn = ReturnType<typeof useDatabase>;

interface AppContentProps {
  db: UseDatabaseReturn;
  toggleTheme: () => void;
}

export const AppContent = memo(function AppContent({ db, toggleTheme }: AppContentProps) {
  const output = useAppStore((s) => s.output);
  const outputSource = useAppStore((s) => s.outputSource);
  const draftSaveStatus = useAppStore((s) => s.draftSaveStatus);
  const { addToast } = useToast();
  const setError = useAppStore((s) => s.setError);
  const setShowApiKeyInput = useAppStore((s) => s.setShowApiKeyInput);
  const setSelectedProject = useAppStore((s) => s.setSelectedProject);
  const currentMemory = useAppStore((s) => s.currentMemory);
  const apiKeyValid = useAppStore((s) => s.apiKeyValid);
  const memoryEntries = useAppStore((s) => s.memoryEntries);
  const selectedTask = useAppStore((s) => s.selectedTask);
  const setSelectedTask = useAppStore((s) => s.setSelectedTask);
  const screenshotBase64 = useAppStore((s) => s.screenshotBase64);
  const setScreenshotBase64 = useAppStore((s) => s.setScreenshotBase64);
  const context = useAppStore((s) => s.context);
  const setContext = useAppStore((s) => s.setContext);
  const isLoading = useAppStore((s) => s.isLoading);
  const runWorkspaceKey = useAppStore((s) => s.runWorkspaceKey);
  const error = useAppStore((s) => s.error);
  const sessions = useAppStore((s) => s.sessions);
  const agentSteps = useAppStore((s) => s.agentSteps);
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const outputRef = useRef<HTMLDivElement>(null);
  const isOnline = useOnlineStatus();
  const [contextError, setContextError] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const handleCopy = useCallback(async () => {
    const current = useAppStore.getState();
    if (!output || (current.isLoading && current.runWorkspaceKey === workspaceKey(current.selectedProject, current.selectedTask))) return;
    const copied = await copyToClipboard(output);
    addToast(t(copied ? 'common.copied' : 'chat.copyFailed'), copied ? 'success' : 'error');
  }, [addToast, output]);

  useEffect(() => subscribeToDraftStorage((key, status) => {
    const state = useAppStore.getState();
    if (workspaceKey(state.selectedProject, state.selectedTask) === key) {
      useAppStore.setState({ draftSaveStatus: status });
    }
  }), []);

  const {
    projects,
    selectedProject,
    handleSaveMemory,
    flushMemoryForSnapshot,
    handleCreateProject,
    handleLoadSession,
    handleClearHistory,
    dirtyMemory,
  } = useProjectData(db);

  const workspaceLoaded = useRef(false);
  useLayoutEffect(() => {
    if (workspaceLoaded.current) return;
    workspaceLoaded.current = true;
    useAppStore.getState().restoreRecentWorkspace(projects.map(project => project.id), TASK_TYPES.map(task => task.id));
  }, [projects]);

  const { codebaseProvider, handleConnect, handleDisconnect } = useCodebase();

  const { handleExecute, handleReset, handleStop } = useExecution(selectedProject, codebaseProvider, db);
  const confirmReset = useCallback(() => {
    const current = useAppStore.getState();
    if (current.isLoading) { handleStop(); return; }
    if ((current.context || current.output || current.screenshotBase64)
        && window.confirm(t('chat.clearConfirm'))) handleReset();
  }, [handleReset, handleStop]);

  const {
    handleAddEntry,
    handleDeleteEntry,
    handleUpdateEntry,
    handleSync,
    handleExportProject,
    handleImportProject,
  } = useMemoryEntries(selectedProject, db);

  const loadingHere = isLoading && runWorkspaceKey === workspaceKey(selectedProject, selectedTask);
  useEffect(() => setContextError(null), [selectedProject, selectedTask]);

  const handleExecuteRef = useRef<(() => Promise<void>) | null>(null);

  useKeyboardShortcuts(
    [
      {
        key: 'Enter',
        modifiers: ['ctrl'],
        action: () => handleExecuteRef.current?.(),
        description: 'Execute',
      },
      {
        key: 'Escape',
        action: () => setShowApiKeyInput(false),
        description: 'Close modal',
      },
      {
        key: 't',
        modifiers: ['ctrl'],
        action: toggleTheme,
        description: 'Toggle theme',
      },
    ],
    !isLoading,
  );

  useEffect(() => {
    if (!isOnline) {
      setError('No internet connection');
    } else if (error === 'No internet connection') {
      setError(null);
    }
  }, [isOnline, setError, error]);

  useEffect(() => {
    handleExecuteRef.current = handleExecute;
  }, [handleExecute]);

  useEffect(() => {
    const handleResetTask = confirmReset;
    const handleExecuteTask = () => { void handleExecute(); };
    const handleCopyOutput = () => handleCopy();
    window.addEventListener('reset-task', handleResetTask);
    window.addEventListener('execute-task', handleExecuteTask);
    window.addEventListener('copy-output', handleCopyOutput);
    return () => {
      window.removeEventListener('reset-task', handleResetTask);
      window.removeEventListener('execute-task', handleExecuteTask);
      window.removeEventListener('copy-output', handleCopyOutput);
    };
  }, [confirmReset, handleExecute, handleCopy]);

  const sidebar = (
    <Sidebar
      projects={projects}
      selectedProject={selectedProject}
      onSelectProject={setSelectedProject}
      onCreateProject={handleCreateProject}
      onDeleteProject={async (id) => {
        const deleted = await db.deleteProject(id);
        if (deleted && !deleteProjectWorkspaces(id)) addToast(t('chat.draftCleanupFailed'), 'error');
        return deleted;
      }}
      onSaveMemory={handleSaveMemory}
      currentMemory={currentMemory}
      apiKeyValid={apiKeyValid}
      showConnection={!selectedTask}
      onSetApiKey={() => setShowApiKeyInput(true)}
      isOnline={isOnline}
      isDbReady={db.isDbReady}
      saving={db.saving || dirtyMemory}
      saveFailed={!!db.writeError}
      memoryEntries={memoryEntries}
      onAddMemoryEntry={handleAddEntry}
      onDeleteMemoryEntry={handleDeleteEntry}
      onUpdateMemoryEntry={handleUpdateEntry}
      onSync={async () => {
        await flushMemoryForSnapshot();
        return handleSync();
      }}
      onExportProject={async project => {
        await flushMemoryForSnapshot(project.id);
        return handleExportProject(project);
      }}
      onImportProject={handleImportProject}
    />
  );

  const projectName = projects.find(project => project.id === selectedProject)?.name;
  const main = (
    <MainContent
      selectedTask={selectedTask}
      onSelectTask={setSelectedTask}
      context={context}
      onContextChange={setContext}
      output={output}
      outputSource={outputSource}
      draftSaveStatus={draftSaveStatus}
      projectId={selectedProject}
      projectName={projectName}
      onShowGuide={() => setShowOnboarding(true)}
      loading={loadingHere}
      busyElsewhere={isLoading && !loadingHere}
      error={error || db.error}
      maxContextLength={SECURITY_CONFIG.maxContextLength}
      apiKeyValid={apiKeyValid}
      onExecute={handleExecute}
      onReset={confirmReset}
      onStop={handleStop}
      onCopy={handleCopy}
      contextError={contextError}
      onContextError={setContextError}
      outputRef={outputRef}
      sessions={sessions}
      onLoadSession={(session) => { handleStop(); handleLoadSession(session); }}
      onClearHistory={() => { if (selectedProject) void handleClearHistory(selectedProject); }}
      agentSteps={agentSteps}
      agentMode={mode === 'agent'}
      codebaseConnected={!!codebaseProvider}
      onModeChange={setMode}
      codebaseProvider={codebaseProvider}
      onCodebaseConnect={handleConnect}
      onCodebaseDisconnect={handleDisconnect}
      screenshotBase64={screenshotBase64}
      onScreenshotChange={(image) => {
        const now = useAppStore.getState();
        if (now.selectedTask === selectedTask && now.selectedProject === selectedProject) setScreenshotBase64(image);
      }}
    />
  );

  return (
    <>
      <MainLayout sidebar={sidebar} main={main} projectName={projectName ?? null} />
      {showOnboarding && (
        <Onboarding onComplete={() => setShowOnboarding(false)} />
      )}
    </>
  );
});
