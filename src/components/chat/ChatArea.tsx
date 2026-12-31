/**
 * Chat input/output area with undo/redo
 * Composes ChatHeader, ChatActions, ChatOutput sub-components
 * @module ChatArea
 * @author ssrjkk
 */

import { getModelInfo } from '../../data/api/types';
import { useAppStore } from '../../store/useAppStore';
import { memo, useCallback, useEffect, useId, useRef, useState, RefObject } from 'react';
import { AutoResizeTextarea } from '../ui';
import { ChatHeader } from './ChatHeader';
import { LazyExportPanel, LazyMetricsDashboard, LazySuspense } from '../features/LazyComponents';
import { ChatActions } from './ChatActions';
import { ChatOutput } from './ChatOutput';
import { t } from '../../lib/i18n';
import type { AgentStep } from '../../data/agent/types';
import type { DraftSaveStatus } from '../../lib/workspaceDrafts';
import type { RequirementReference } from '../../lib/requirementReferences';
import { useHistory } from '../../hooks/useHistory';

interface ChatAreaProps {
  context: string;
  onContextChange: (value: string) => void;
  output: string;
  outputSource?: string | null;
  draftSaveStatus?: DraftSaveStatus;
  projectId?: number | null;
  projectName?: string;
  loading: boolean;
  busyElsewhere?: boolean;
  error: string | null;
  maxContextLength: number;
  selectedTask: string | null;
  hasScreenshot?: boolean;
  apiKeyValid: boolean;
  onExecute: () => void;
  onReset: () => void;
  onStop?: () => void;
  onCopy: () => void;
  contextError: string | null;
  onContextError: (error: string | null) => void;
  outputRef?: RefObject<HTMLDivElement | null>;
  agentSteps?: AgentStep[];
  agentMode?: boolean;
  codebaseConnected?: boolean;
}

export const ChatArea = memo(function ChatArea({
  context,
  onContextChange,
  output,
  outputSource = null,
  draftSaveStatus = 'idle',
  projectId = null,
  projectName,
  loading,
  busyElsewhere = false,
  error,
  maxContextLength,
  selectedTask,
  hasScreenshot = false,
  apiKeyValid,
  onExecute,
  onReset,
  onStop,
  onCopy,
  contextError,
  onContextError,
  outputRef,
  agentSteps,
}: ChatAreaProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultId = useId();
  const sourceIsStale = !!output && !loading && outputSource !== null && context !== outputSource;
  const goToSource = () => {
    inputRef.current?.focus({ preventScroll: true });
    inputRef.current?.scrollIntoView({ block: 'center' });
  };
  const goToReference = (reference: RequirementReference) => {
    const input = inputRef.current;
    if (!input || sourceIsStale || outputSource == null || input.value !== outputSource.replace(/\r\n?/g, '\n')) return;
    goToSource();
    input.setSelectionRange(reference.start, reference.end);
    const style = getComputedStyle(input);
    const mirror = document.createElement('div');
    Object.assign(mirror.style, {
      position: 'fixed', visibility: 'hidden', pointerEvents: 'none', boxSizing: 'border-box',
      width: `${input.clientWidth}px`, padding: style.padding, font: style.font,
      letterSpacing: style.letterSpacing, whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
      tabSize: style.tabSize,
    });
    mirror.append(input.value.slice(0, reference.start));
    const marker = document.createElement('span');
    marker.textContent = input.value.slice(reference.start, reference.end);
    mirror.append(marker);
    document.body.append(mirror);
    input.scrollTop = Math.max(0, marker.getBoundingClientRect().top - mirror.getBoundingClientRect().top - input.clientHeight / 3);
    mirror.remove();
  };
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [showMetrics, setShowMetrics] = useState(false);
  const handleShowExport = useCallback(() => setShowExportPanel(prev => !prev), []);

  const { state: history, setState: setHistory, undo, redo, canUndo, canRedo } = useHistory(context);
  useEffect(() => {
    if (context !== history.present) setHistory(context, true);
  }, [context, history.present, setHistory]);

  const changeDraft = (value: string) => {
    setHistory(value);
    onContextChange(value);
  };
  const undoDraft = () => {
    const previous = history.past[history.past.length - 1];
    if (previous === undefined) return;
    undo();
    onContextChange(previous);
  };
  const redoDraft = () => {
    const next = history.future[0];
    if (next === undefined) return;
    redo();
    onContextChange(next);
  };

  const selectedProvider = useAppStore((state) => state.provider);
  const selectedModel = useAppStore((state) => state.model);
  const unsupportedImage = selectedTask === 'screenshot_analysis'
    && getModelInfo(selectedProvider, selectedModel)?.supportsVision !== true;

  const canExecute =
    selectedTask &&
    (selectedTask === 'screenshot_analysis' ? hasScreenshot : context.trim()) &&
    apiKeyValid && !unsupportedImage;

  const hints = [
    t('chat.hintLogin'),
    t('chat.hintRestApi'),
    t('chat.hintNavbar'),
    t('chat.hintCheckout'),
  ];

  return (
    <div className="space-y-5">
      <div className="document-pair">
        <div className="workspace-panel-jump">
          <a href={`#${resultId}`} className="workspace-inline-button" onClick={event => {
            event.preventDefault();
            resultHeadingRef.current?.focus({ preventScroll: true });
            resultHeadingRef.current?.scrollIntoView({ block: 'start' });
          }}>{t('chat.jumpToResult')}</a>
        </div>
        <div className="min-w-0 space-y-3">
          <section className="workspace-paper workspace-editor">
            <ChatHeader
              context={context}
              testCases={selectedTask === 'test_cases'}
              onContextChange={changeDraft}
              maxContextLength={maxContextLength}
              canUndo={canUndo}
              canRedo={canRedo}
              onUndo={undoDraft}
              onRedo={redoDraft}
            />
            <AutoResizeTextarea
              value={context}
              inputRef={inputRef}
              onChange={e => { changeDraft(e.target.value); if (e.target.value.length > 20) onContextError(null); }}
              onKeyDown={event => {
                if (!(event.ctrlKey || event.metaKey) || event.altKey || event.nativeEvent.isComposing) return;
                const key = event.key.toLowerCase();
                if (key !== 'z' && key !== 'y') return;
                event.preventDefault();
                if (key === 'y' || event.shiftKey) redoDraft();
                else undoDraft();
              }}
              placeholder={t('chat.placeholder')}
              maxLength={maxContextLength}
              variant="document" className="min-h-32"
              aria-label={t('chat.taskInputLabel')}
            />
            {contextError && (
              <p className="text-amber-400 text-xs mt-2 animate-slideUp">
                ⚠️ {contextError}
              </p>
            )}
            {!context && selectedTask && !loading && (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-xs text-gray-500">{t('chat.tryLabel')}</span>
                {hints.map(hint => (
                  <button
                    key={hint}
                    onClick={() => changeDraft(hint)}
                    className="text-xs px-2.5 py-1 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            )}
            <footer className="desk-source-meta">
              <p>{t(projectId === null ? 'chat.personalWorkingCopy' : 'chat.projectWorkingCopy')}</p>
              <span role="status" data-warning={draftSaveStatus === 'failed' || draftSaveStatus === 'conflict'}>
                {draftSaveStatus === 'saved' ? t('chat.draftSaved')
                  : draftSaveStatus === 'pending' ? t('chat.draftSaving')
                  : draftSaveStatus === 'failed' ? t('chat.draftFailed')
                  : draftSaveStatus === 'conflict' ? t('chat.draftConflict') : null}
              </span>
              {selectedTask === 'screenshot_analysis' && <p className="basis-full">{t('chat.attachmentTemporary')}</p>}
            </footer>
          </section>

          {unsupportedImage && <p role="status" className="text-sm text-gray-700 dark:text-gray-300">
            {t('chat.visionRequired')}
          </p>}
          <ChatActions
            loading={loading}
            canExecute={!!canExecute && !busyElsewhere}
            busyElsewhere={busyElsewhere}
            hasWork={!!(context || output || hasScreenshot)}
            onExecute={onExecute}
            onReset={onReset}
            onStop={onStop}
            apiKeyValid={apiKeyValid}
          />

          {error && (
            <div
              className="p-4 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-red-600 dark:text-red-400 text-sm animate-slideUp"
              role="alert"
              aria-live="assertive"
            >
              <div className="flex items-start gap-3">
                <span className="text-lg">⚠️</span>
                <div>
                  <p className="font-medium">{t('chat.errorTitle')}</p>
                  <p className="mt-1 opacity-80">{error}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <ChatOutput
            output={output}
            notice={!!output && !loading && selectedTask === 'screenshot_analysis' ? t('chat.screenshotResultNote') : undefined}
            headingId={resultId}
            headingRef={resultHeadingRef}
            source={outputSource}
            sourceIsStale={sourceIsStale}
            onJumpToSource={goToSource}
            onJumpToReference={goToReference}
            testCases={selectedTask === 'test_cases'}
            bugReport={selectedTask === 'bug_report'}
            monospace={selectedTask === 'automation_code' || selectedTask === 'ci_pipeline'}
            loading={loading}
            onCopy={onCopy}
            onShowExport={handleShowExport}
            outputRef={outputRef}
            agentSteps={agentSteps}
          />

          {showExportPanel && output && !loading && (
            <LazySuspense>
              <LazyExportPanel
                output={output}
                context={outputSource ?? undefined}
                taskType={selectedTask || undefined}
                projectName={projectName}
                onClose={() => setShowExportPanel(false)}
              />
            </LazySuspense>
          )}
        </div>
      </div>

      <div className="flex justify-start">
        <button
          onClick={() => setShowMetrics(!showMetrics)}
          className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors flex items-center gap-1"
        >
          {showMetrics ? t('chat.hideMetrics') : t('chat.showMetrics')}
        </button>
      </div>

      {showMetrics && (
        <LazySuspense>
          <LazyMetricsDashboard onClose={() => setShowMetrics(false)} />
        </LazySuspense>
      )}
    </div>
  );
});
