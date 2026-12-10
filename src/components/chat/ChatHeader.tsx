/**
 * Chat input header with undo/redo and word count
 * @module ChatHeader
 * @author ssrjkk
 */

import { useMemo, memo } from 'react';
import { ContextPresets } from '../panels/ContextPresets';
import { ProviderModelSelector } from '../selectors/ProviderModelSelector';
import { t } from '../../lib/i18n';

interface ChatHeaderProps {
  context: string;
  onContextChange: (value: string) => void;
  maxContextLength: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export const ChatHeader = memo(function ChatHeader({
  context, onContextChange, maxContextLength, canUndo, canRedo, onUndo, onRedo,
}: ChatHeaderProps) {
  const wordCount = useMemo(() => context.trim().split(/\s+/).filter(Boolean).length, [context]);
  const charCount = context.length;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('chat.taskDescription')}</h3>
        <ContextPresets onSelect={onContextChange} currentContext={context} />
        <ProviderModelSelector />
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={`p-1.5 rounded-lg transition-colors ${
            canUndo
              ? 'hover:bg-gray-100 dark:hover:bg-white/10 text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              : 'text-gray-400 dark:text-gray-600 cursor-not-allowed'
          }`}
          aria-label={t('chat.undoLabel')}
          title={t('chat.undoLabel')}
        >
          ↶
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={`p-1.5 rounded-lg transition-colors ${
            canRedo
              ? 'hover:bg-gray-100 dark:hover:bg-white/10 text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              : 'text-gray-400 dark:text-gray-600 cursor-not-allowed'
          }`}
          aria-label={t('chat.redoLabel')}
          title={t('chat.redoLabel')}
        >
          ↷
        </button>
        <span className="text-xs text-gray-500 ml-2" aria-live="polite">
          {t('chat.wordCount', { count: String(wordCount), chars: String(charCount), max: String(maxContextLength) })}
        </span>
      </div>
    </div>
  );
});
