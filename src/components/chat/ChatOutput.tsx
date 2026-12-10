/**
 * Chat output display with streaming cursor
 * @module ChatOutput
 * @author ssrjkk
 */

import { useEffect, useRef, useMemo, memo, RefObject } from 'react';
import { RippleButton } from '../ui';
import { parseTestCaseDocument } from '../../lib/testCaseDocument';
import { TestCaseResults } from './TestCaseResults';
import { AgentTimeline } from './AgentTimeline';
import { t } from '../../lib/i18n';
import type { AgentStep } from '../../data/agent/types';

function StreamingCursor() {
  return (
    <span className="inline-block w-2 h-4 bg-indigo-400 ml-1 animate-pulse" />
  );
}

function LoadingIndicator() {
  return (
    <span className="inline-block min-w-12 animate-pulse">...</span>
  );
}

interface ChatOutputProps {
  output: string;
  monospace?: boolean;
  testCases?: boolean;
  loading: boolean;
  onCopy: () => void;
  onShowExport: () => void;
  outputRef?: RefObject<HTMLDivElement | null>;
  agentSteps?: AgentStep[];
}

export const ChatOutput = memo(function ChatOutput({
  output,
  monospace = false,
  testCases = false,
  loading,
  onCopy,
  onShowExport,
  outputRef: externalRef,
  agentSteps,
}: ChatOutputProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const followTail = useRef(true);
  const outputRef = useMemo(() => externalRef || internalRef, [externalRef]);
  const outputWordCount = useMemo(() => output.trim().split(/\s+/).filter(Boolean).length, [output]);

  const cases = useMemo(() => testCases && !loading ? parseTestCaseDocument(output) : null, [testCases, loading, output]);

  useEffect(() => {
    if (loading && followTail.current && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [loading, output, outputRef]);

  useEffect(() => {
    if (cases && outputRef.current) outputRef.current.scrollTop = 0;
  }, [cases, outputRef]);

  const raw = (
    <pre className={`whitespace-pre-wrap wrap-anywhere leading-relaxed text-(--workspace-ink) ${monospace ? 'font-mono' : 'font-sans'}`}>
      {output}
      {loading && <StreamingCursor />}
    </pre>
  );

  return (
    <section className="workspace-paper workspace-result">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h3 className="workspace-pane-title">
            {loading ? t('chat.generating') : t('chat.output')}
          </h3>
          {output && (
            <span className="text-xs text-gray-500">
              {t('chat.wordsGenerated', { count: String(outputWordCount) })}
            </span>
          )}
        </div>
        {output && !loading && (
          <div className="flex items-center gap-2">
            <RippleButton onClick={onCopy} variant="secondary" className="!px-3 !py-1.5 !text-xs" aria-label={t('chat.copyOutput')}>
              {t('common.copy')}
            </RippleButton>
            <RippleButton
              onClick={onShowExport}
              variant="secondary"
              className="!px-3 !py-1.5 !text-xs"
              aria-label={t('chat.exportOptions')}
            >
              {t('common.export')}
            </RippleButton>
          </div>
        )}
      </div>

      {loading && !output && (
        <div className="mb-4 p-4 bg-indigo-500/10 border border-indigo-500/20 rounded-xl animate-fadeIn">
          <div className="flex items-center gap-3 text-sm text-indigo-600 dark:text-indigo-300">
            <div className="w-5 h-5 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin" />
            <span>{t('chat.aiThinking')}<LoadingIndicator /></span>
          </div>
        </div>
      )}

      <div
        ref={outputRef as React.RefObject<HTMLDivElement>}
        onScroll={event => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          followTail.current = scrollHeight - scrollTop - clientHeight < 24;
        }}
        className={`border-t border-(--workspace-border) px-0.5 pt-3 text-sm leading-relaxed ${cases ? "" : "max-h-[32rem] overflow-y-auto"}`}
      >
        {output ? (cases ? <TestCaseResults cases={cases} raw={<div className="max-h-[32rem] overflow-y-auto">{raw}</div>} /> : raw) : (
          <div className="py-8 text-center text-(--workspace-muted)">{t('chat.waitingResponse')}</div>
        )}
      </div>

      {agentSteps && agentSteps.length > 0 && (
        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-white/5">
          <AgentTimeline steps={agentSteps} isRunning={loading} />
        </div>
      )}
    </section>
  );
});
