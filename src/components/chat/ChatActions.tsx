/**
 * Chat action buttons (execute, reset)
 * @module ChatActions
 * @author ssrjkk
 */

import { RippleButton } from '../ui';
import { t } from '../../lib/i18n';

interface ChatActionsProps {
  loading: boolean;
  canExecute: boolean;
  hasWork: boolean;
  onExecute: () => void;
  onReset: () => void;
  onStop?: () => void;
  apiKeyValid: boolean;
}

export function ChatActions({
  loading,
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
        {loading && onStop ? (
          <RippleButton onClick={onStop} variant="secondary">{t('chat.stop')}</RippleButton>
        ) : !loading && hasWork && (
          <RippleButton onClick={onReset} variant="secondary">
            {t('chat.reset')}
          </RippleButton>
        )}
      </div>

      {!apiKeyValid && !loading && (
        <p className="text-xs text-center text-gray-500">
          {t('chat.apiKeyHint')}
        </p>
      )}
    </>
  );
}
