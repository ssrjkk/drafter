/**
 * Main content area with tabs and lazy loading
 * @module MainContent
 * @author ssrjkk
 */

import { memo, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { RequirementsReview } from '../panels/RequirementsReview';
import { describeTask, taskDisplayName } from '../selectors/taskLibraryCopy';
import { TaskSelector } from '../selectors/TaskSelector';
import { LazyChatArea, LazyCodebasePanel, LazySessionHistory, LazyScreenshotUploader, LazySuspense } from './LazyComponents';
import { TabPanel, Tabs } from '../ui';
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
  projectName?: string;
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
  projectName,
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
  const [keptStarter, setKeptStarter] = useState<{ projectId: number | null; task: string } | null>(null);
  const starterInput = useRef<HTMLTextAreaElement>(null);
  const pickerId = useId();
  const pickerButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const pendingFocus = useRef<'search' | 'summary' | 'starter' | null>(null);
  const choosingTask = !selectedTask || pickerOpen;
  const screenshot = selectedTask === 'screenshot_analysis';

  useEffect(() => {
    const target = pendingFocus.current === 'search' ? searchInput.current
      : pendingFocus.current === 'summary' ? pickerButton.current : pendingFocus.current === 'starter' ? starterInput.current : null;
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
    const fromStarter = !selectedTask && !!context.trim();
    onSelectTask(id);
    setKeptStarter(fromStarter && openWorkspace(workspaceKey(projectId, null)).copy.context.trim()
      ? { projectId, task: id } : null);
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
    { id: 'review', label: t('chat.reviewTab') },
    { id: 'history', label: t('chat.historyTab'), badge: sessions.length > 0 ? sessions.length : undefined },
  ];

  const modeTabs = [
    { id: 'prompt', label: 'Prompt', accentColor: 'indigo' },
    { id: 'agent', label: 'Agent', accentColor: 'emerald' },
  ];

  return (
    <div className="space-y-4 md:space-y-5">
      <Tabs variant="line" tabs={mainTabs} activeTab={activeTab}
        onChange={id => setActiveTab(id as TabType)}
        actions={<button type="button" className="workspace-guide" onClick={onShowGuide} aria-label={t('chat.quickGuide')}>
          <span className="workspace-guide-word">{t('chat.quickGuide')}</span>
          <svg className="workspace-guide-icon" width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
            <circle cx="10" cy="10" r="8" />
            <path d="M8 7.8a2 2 0 1 1 3.2 1.6c-.8.6-1.2 1.1-1.2 2M10 14h.01" strokeLinecap="round" />
          </svg>
        </button>}>
        <TabPanel tabId="review" activeTab={activeTab} className="mt-4">
          {activeTab === 'review' && <RequirementsReview projectId={projectId} />}
        </TabPanel>
        <TabPanel tabId="history" activeTab={activeTab} className="mt-4">
          {activeTab === 'history' && (
            <LazySuspense>
              <LazySessionHistory sessions={sessions} onLoadSession={loadSession} onClearHistory={onClearHistory} />
            </LazySuspense>
          )}
        </TabPanel>
        <TabPanel tabId="new" activeTab={activeTab} className="mt-4 space-y-4 md:space-y-5">
          {activeTab === 'new' && <>
          {!selectedTask && (
              <section className="workspace-paper workspace-starter space-y-3" aria-labelledby="starter-heading">
                <h2 className="workspace-document-title" id="starter-heading"><span className="workspace-step" aria-hidden="true">01</span>{t('chat.startTask')}</h2>
                <label className="sr-only" htmlFor={`${pickerId}-starter`}>{t('chat.starterLabel')}</label>
                <textarea ref={starterInput} id={`${pickerId}-starter`} maxLength={maxContextLength} rows={4}
                  value={context} onChange={event => onContextChange(event.target.value)}
                  placeholder={t('chat.starterPlaceholder')}
                  className="workspace-source workspace-writing-input" />
                <div className="desk-draft-footer">
                  <span className="text-xs text-(--workspace-muted)" role="status">
                    {t(draftSaveStatus === 'saved' ? 'chat.draftSaved' : draftSaveStatus === 'pending' ? 'chat.draftSaving'
                      : draftSaveStatus === 'failed' ? 'chat.draftFailed' : draftSaveStatus === 'conflict' ? 'chat.draftConflict' : 'chat.starterHelp')}
                  </span>
                  <button type="button" className="workspace-primary-button" onClick={() => searchInput.current?.focus()}>{t('chat.chooseOutput')}</button>
                </div>
              </section>
          )}
          {selectedTask && (
            <section aria-label={t('task.current')} className="workspace-document-head">
              <div className="min-w-0">
                <p className="desk-context-label">{t('task.resultType')}</p>
                <h2 className="workspace-document-title">{taskDisplayName(selectedTask)}</h2>
                <p className="mt-1 text-sm text-(--workspace-muted)">{describeTask(selectedTask)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="workspace-quiet-button" onClick={() => {
                  pendingFocus.current = 'starter';
                  setPickerOpen(false);
                  onSelectTask(null);
                }}>{t('chat.startTask')}</button>
              <button ref={pickerButton} type="button" aria-controls={pickerId} aria-expanded={pickerOpen}
                onClick={togglePicker} className="workspace-quiet-button">
                {pickerOpen ? t('task.closePicker') : t('task.change')}
              </button>
              </div>
            </section>
          )}

          <div id={pickerId} hidden={!choosingTask}>
            {choosingTask && (
              <>
                {!selectedTask && (
                  <div className="desk-picker-heading">
                    <h2 className="workspace-index-title"><span className="workspace-step" aria-hidden="true">02</span>{t('task.pick')}</h2>
                    <p className="text-sm text-(--workspace-muted)">{t('task.resultHint')}</p>
                  </div>
                )}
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

          {keptStarter && keptStarter.projectId === projectId && keptStarter.task === selectedTask && (
            <p className="text-sm text-(--workspace-muted)" role="status">{t('chat.starterKept')}</p>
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
                projectName={projectName}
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
          </>}
        </TabPanel>
      </Tabs>
    </div>
  );
});
