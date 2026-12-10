/**
 * Main content area with tabs and lazy loading
 * @module MainContent
 * @author ssrjkk
 */

import { memo, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { ReviewPacket } from '../panels/ReviewPacket';
import { RequirementsReview } from '../panels/RequirementsReview';
import { taskDisplayName } from '../selectors/taskLibraryCopy';
import { TaskSelector } from '../selectors/TaskSelector';
import { LazyChatArea, LazyCodebasePanel, LazySessionHistory, LazyScreenshotUploader, LazySuspense } from './LazyComponents';
import { Tabs } from '../ui';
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
  onShowGuide: () => void;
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
  onShowGuide,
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
  const [focusReviewRequest, setFocusReviewRequest] = useState(0);
  const pickerId = useId();
  const pickerButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const pendingFocus = useRef<'search' | 'summary' | null>(null);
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
      <div className="workspace-navigation">
        <Tabs variant="line" tabs={mainTabs} activeTab={activeTab} onChange={(id) => setActiveTab(id as TabType)} />
        <button type="button" className="workspace-guide" onClick={onShowGuide}>{t('chat.quickGuide')}</button>
      </div>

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
          {!selectedTask && (
            <>
              <ReviewPacket onStart={() => setFocusReviewRequest(value => value + 1)}
                onBrowse={() => searchInput.current?.focus()} />
              <RequirementsReview projectId={projectId} focusRequest={focusReviewRequest} />
            </>
          )}
          {selectedTask && (
            <section aria-label={t('task.current')} className="workspace-document-head">
              <div className="min-w-0">
                <div className="workspace-eyebrow">{t('task.current')}</div>
                <h2 className="workspace-document-title">{taskDisplayName(selectedTask)}</h2>
              </div>
              <button ref={pickerButton} type="button" aria-controls={pickerId} aria-expanded={pickerOpen}
                onClick={togglePicker} className="workspace-quiet-button">
                {pickerOpen ? t('task.closePicker') : t('task.change')}
              </button>
            </section>
          )}

          <div id={pickerId} hidden={!choosingTask}>
            {choosingTask && (
              <>
                {!selectedTask && <h2 className="workspace-index-title">{t('task.pick')}</h2>}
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
              variant="line"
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

          {selectedTask && <RequirementsReview projectId={projectId} />}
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
