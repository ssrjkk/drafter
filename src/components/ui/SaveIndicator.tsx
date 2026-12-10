/**
 * Auto-save indicator
 * @module SaveIndicator
 * @author ssrjkk
 */

import { memo } from 'react';
import { t } from '../../lib/i18n';

interface SaveIndicatorProps {
  saving: boolean;
}

export const SaveIndicator = memo(function SaveIndicator({ saving }: SaveIndicatorProps) {
  return (
    <div
      className="flex items-center gap-2 text-xs text-(--workspace-muted)"
      role="status"
      aria-live="polite"
    >
      {saving ? (
        <>
          <div className="w-4 h-4 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
          {t('project.saving')}
        </>
      ) : (
        <>
          <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t('project.saved')}
        </>
      )}
    </div>
  );
});
