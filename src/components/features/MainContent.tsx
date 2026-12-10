/**
 * Main content area with tabs and lazy loading
 * @module MainContent
 * @author ssrjkk
 */

import { memo, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { RequirementsReview } from '../panels/RequirementsReview';
import { TaskSelector } from '../selectors/TaskSelector';
import { LazyChatArea, LazyCodebasePanel, LazySessionHistory, LazyScreenshotUploader, LazySuspense } from './LazyComponents';
import { GlassCard, Tabs } from '../ui';
import { TASK_TYPES } from '../../config';
import { t } from '../../lib/i18n';
import type { TabType } from '../../types';
import type { AgentStep } from '../../data/agent/types';
import type { CodebaseProvider } from '../../data/codebase/CodebaseProvider';
import type { Session } from '../../domain/entities/Session';
import { openWorkspace, workspaceKey, type DraftSaveStatus } from '../../lib/workspaceDrafts';

interface MainContentProps {
  selectedTask: string | null;
  onSelectTask: (task: string | null) => void;
  context: string;
  onContextChange: (context: string) => void;
  output: string;
  outputSource: string | null;
  draftSaveStatus: DraftSaveStatus;
  projectId: number | null;
  loading: boolean;
  busyElsewhere: boolean;
  error: string | null;
  maxContextLength: number;
  apiKeyValid: boolean;
  onExecute: () => void;
  onReset: () => void;
  onStop: () => void;
  onCopy: () => void;
  contextError: string | null;
  onContextError: (error: string | null) => void;
  outputRef: RefObject<HTMLDivElement | null>;
  sessions: Session[];
  onLoadSession: (session: Session) => void;
  onClearHistory: () => void;
  agentSteps?: AgentStep[];
  agentMode?: boolean;
  codebaseConnected?: boolean;
  onModeChange?: (mode: 'prompt' | 'agent') => void;
  codebaseProvider?: CodebaseProvider | null;
  onCodebaseConnect?: (provider: CodebaseProvider) => void;
  onCodebaseDisconnect?: () => void;
  screenshotBase64: string | null;
  onScreenshotChange: (base64: string | null) => void;
}

export const MainContent = memo(function MainContent({
  selectedTask,
  onSelectTask,
  context,
  onContextChange,
  output,
  outputSource,
  draftSaveStatus,
  projectId,
  loading,
  busyElsewhere,
  error,
  maxContextLength,
  apiKeyValid,
  onExecute,
  onReset,
  onStop,
  onCopy,
  contextError,
  onContextError,
  outputRef,
  sessions,
  onLoadSession,
  onClearHistory,
  agentSteps,
  agentMode,
  codebaseConnected,
  onModeChange,
  codebaseProvider,
  onCodebaseConnect,
  onCodebaseDisconnect,
  screenshotBase64,
  onScreenshotChange,
}: MainContentProps) {
  const [activeTab, setActiveTab] = useState<TabType>('new');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editorRevision, setEditorRevision] = useState(0);
  const pickerId = useId();
  const pickerButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const pendingFocus = useRef<'search' | 'summary' | null>(null);
  const task = TASK_TYPES.find(item => item.id === selectedTask);
  const choosingTask = !selectedTask || pickerOpen;
  const screenshot = selectedTask === 'screenshot_analysis';

  useEffect(() => {
    const target = pendingFocus.current === 'search' ? searchInput.current
      : pendingFocus.current === 'summary' ? pickerButton.current : null;
    if (target) {
      target.focus();
      pendingFocus.current = null;
    }
  }, [activeTab, pickerOpen, selectedTask]);

  const togglePicker = () => {
    pendingFocus.current = pickerOpen ? 'summary' : 'search';
    setPickerOpen(!pickerOpen);
  };

  const selectTask = (id: string) => {
    if (id !== selectedTask) {
      onContextError(null);
    }
    if (id === 'screenshot_analysis' && agentMode) onModeChange?.('prompt');
    pendingFocus.current = 'summary';
    onSelectTask(id);
    setPickerOpen(false);
  };

  const loadSession = (session: Session) => {
    const oldContext = openWorkspace(workspaceKey(projectId, session.task_type)).copy.context;
    if (oldContext && oldContext !== session.context && !window.confirm(t('chat.restoreSessionConfirm'))) return;
    if (session.task_type === 'screenshot_analysis' && agentMode) onModeChange?.('prompt');
    onLoadSession(session);
    setEditorRevision(rev => rev + 1);
    setPickerOpen(false);
    setActiveTab('new');
    pendingFocus.current = 'summary';
  };

  const mainTabs = [
    { id: 'new', label: t('chat.newTab') },
    { id: 'history', label: t('chat.historyTab'), badge: sessions.length > 0 ? sessions.length : undefined },
  ];

  const modeTabs = [
    { id: 'prompt', label: 'Prompt', accentColor: 'indigo' },
    { id: 'agent', label: 'Agent', accentColor: 'emerald' },
  ];

  return (
    <div className="space-y-4 md:space-y-5">
      <Tabs tabs={mainTabs} activeTab={activeTab} onChange={(id) => setActiveTab(id as TabType)} />

      {activeTab === 'history' ? (
        <LazySuspense>
          <LazySessionHistory
            sessions={sessions}
            onLoadSession={loadSession}
            onClearHistory={onClearHistory}
          />
        </LazySuspense>
      ) : (
        <>
          <RequirementsReview projectId={projectId} />
          {selectedTask && (
            <GlassCard className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2">
              <div className="flex min-w-0 items-center gap-3">
                {task && (
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm"
                    style={{ backgroundColor: `${task.color}20` }}>
                    {task.icon}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-xs text-gray-600 dark:text-gray-400">{t('task.current')}</p>
                  <h2 className="break-words text-sm font-semibold text-gray-900 dark:text-gray-100">{task?.label ?? selectedTask}</h2>
                </div>
              </div>
              <button
                ref={pickerButton}
                type="button"
                aria-controls={pickerId}
                aria-expanded={pickerOpen}
                onClick={togglePicker}
                className="min-h-10 rounded-lg border border-gray-300 bg-white/80 px-3 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-white/15 dark:bg-white/5 dark:text-gray-100 dark:hover:bg-white/10"
              >
                {pickerOpen ? t('task.closePicker') : t('task.change')}
              </button>
            </GlassCard>
          )}

          <div id={pickerId} hidden={!choosingTask}>
            {choosingTask && (
              <>
                {!selectedTask && <p className="mb-3 text-center text-sm text-gray-600 dark:text-gray-400">{t('task.pick')}</p>}
                <TaskSelector selectedTask={selectedTask} onSelect={selectTask} searchRef={searchInput} />
              </>
            )}
          </div>

          {screenshot && (
            <LazySuspense>
              <LazyScreenshotUploader
                screenshotBase64={screenshotBase64}
                onError={onContextError}
                onScreenshotChange={onScreenshotChange}
              />
            </LazySuspense>
          )}

          {!screenshot && codebaseConnected && onModeChange && (
            <Tabs
              tabs={modeTabs}
              activeTab={agentMode ? 'agent' : 'prompt'}
              onChange={(id) => onModeChange(id as 'prompt' | 'agent')}
            />
          )}

          {selectedTask && (
            <LazySuspense>
              <LazyChatArea
                key={`${projectId ?? 'personal'}:${selectedTask}:${editorRevision}`}
                context={context}
                onContextChange={onContextChange}
                output={output}
                outputSource={outputSource}
                draftSaveStatus={draftSaveStatus}
                projectId={projectId}
                loading={loading}
                busyElsewhere={busyElsewhere}
                error={error}
                maxContextLength={maxContextLength}
                selectedTask={selectedTask}
                hasScreenshot={!!screenshotBase64}
                apiKeyValid={apiKeyValid}
                onExecute={onExecute}
                onReset={onReset}
                onStop={onStop}
                onCopy={onCopy}
                contextError={contextError}
                onContextError={onContextError}
                outputRef={outputRef}
                agentSteps={agentSteps}
                agentMode={agentMode && !screenshot}
                codebaseConnected={codebaseConnected}
              />
            </LazySuspense>
          )}

          {!screenshot && (
            <LazySuspense>
              <LazyCodebasePanel
                provider={codebaseProvider ?? null}
                onConnect={onCodebaseConnect ?? (() => {})}
                onDisconnect={onCodebaseDisconnect ?? (() => {})}
              />
            </LazySuspense>
          )}
        </>
      )}
    </div>
  );
});
