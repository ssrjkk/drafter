/**
 * Chat action buttons (execute, reset)
 * @module ChatActions
 * @author ssrjkk
 */

import { RippleButton } from '../ui';
import { t } from '../../lib/i18n';
import { useAppStore } from '../../store/useAppStore';

interface ChatActionsProps {
  loading: boolean;
  busyElsewhere?: boolean;
  canExecute: boolean;
  hasWork: boolean;
  onExecute: () => void;
  onReset: () => void;
  onStop?: () => void;
  apiKeyValid: boolean;
}

export function ChatActions({
  loading,
  busyElsewhere = false,
  canExecute,
  hasWork,
  onExecute,
  onReset,
  onStop,
  apiKeyValid,
}: ChatActionsProps) {
  return (
    <>
      <div className="flex items-center gap-4">
        <RippleButton
          onClick={onExecute}
          disabled={!canExecute || loading}
          className="flex-1 !py-4 text-base"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-3">
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="flex items-center">
                {t('chat.generatingButton')}
              </span>
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              {t('chat.execute')}
            </span>
          )}
        </RippleButton>
        {(loading || busyElsewhere) && onStop ? (
          <RippleButton onClick={onStop} variant="secondary">{t('chat.stop')}</RippleButton>
        ) : !loading && hasWork && (
          <RippleButton onClick={onReset} variant="secondary">
            {t('chat.reset')}
          </RippleButton>
        )}
      </div>

      {busyElsewhere && <p role="status" className="text-sm text-gray-600 dark:text-gray-400">{t('chat.busyElsewhere')}</p>}
      {!apiKeyValid && !loading && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-(--workspace-muted)">{t('chat.apiKeyHint')}</span>
          <button type="button" onClick={() => useAppStore.getState().setShowApiKeyInput(true)}
            className="min-h-9 text-(--workspace-accent) underline decoration-from-font underline-offset-4">
            {t('apiKey.connectLabel')}
          </button>
        </div>
      )}
    </>
  );
}
