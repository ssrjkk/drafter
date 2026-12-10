/**
 * Root application component
 * @module App
 * @author ssrjkk
 */

import { useEffect, useState, lazy, type ReactNode } from 'react';
import { AppContent } from './components/features/AppContent';
import { MasterPasswordModal } from './components/modals/MasterPasswordModal';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { SkeletonCard } from './components/ui/Skeleton';
import { ToastProvider, useToast } from './components/ui/Toast';
import { useTheme } from './hooks/useTheme';
import { useDatabase } from './hooks/useDatabase';
import { useAppLifecycle } from './hooks/useAppLifecycle';
import { loadProviderCredentials } from './lib/providerCredentials';
import { ErrorService } from './lib/errorService';
import { keyManager } from './lib/keyManagement';
import { sanitizeErrorForDisplay } from './lib/utils';
import { UseCasesProvider } from './presentation';
import { useAppStore } from './store/useAppStore';
import { APP_NAME, APP_FOOTER } from './lib/constants';
import { t } from './lib/i18n';
import { LazySuspense } from './components/features/LazyComponents';

const ApiKeyModal = lazy(() => import('./components/modals/ApiKeyModal').then(m => ({ default: m.ApiKeyModal })));
const CommandPalette = lazy(() => import('./components/ui/CommandPalette').then(m => ({ default: m.CommandPalette })));
const KeyboardShortcutsModal = lazy(() => import('./components/ui/KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal })));

function WorkspaceFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-(--workspace-background)">
      {children}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppInner />
      </ToastProvider>
    </ErrorBoundary>
  );
}

function AppInner() {
  const showApiKeyInput = useAppStore((s) => s.showApiKeyInput);
  const setProviderKey = useAppStore((s) => s.setProviderKey);
  const setShowApiKeyInput = useAppStore((s) => s.setShowApiKeyInput);
  const db = useDatabase();
  const { isDark, toggleTheme } = useTheme();
  const [keyReady, setKeyReady] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const { addToast } = useToast();

  useAppLifecycle();

  useEffect(() => {
    const unsub = ErrorService.subscribe((error) => {
      if (!error.recoverable) {
        addToast(`${error.code}: ${sanitizeErrorForDisplay(error.message)}`, 'error');
      }
    });
    return unsub;
  }, [addToast]);

  useEffect(() => {
    const handleToggle = () => setShowCommandPalette(prev => !prev);
    const handleClose = () => setShowCommandPalette(false);
    window.addEventListener('toggle-command-palette', handleToggle);
    window.addEventListener('close-all-modals', handleClose);

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setShowShortcuts(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('toggle-command-palette', handleToggle);
      window.removeEventListener('close-all-modals', handleClose);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    keyManager.hasStoredSalt().then(has => {
      if (!mounted) return;
      if (!has) setKeyReady(true);
    }).catch((err) => {
      if (!mounted) return;
      ErrorService.report('DB_INIT', `salt-check: ${err instanceof Error ? err.message : String(err)}`);
      setKeyReady(true);
    });
    return () => { mounted = false; };
  }, []);

  const handleMasterPasswordSuccess = () => {
    // Populate the vault before exposing controls; a late load cannot replace an edit.
    let unreadable = false;
    void loadProviderCredentials(() => { unreadable = true; }).then((keys) => {
      for (const [provider, key] of Object.entries(keys)) {
        setProviderKey(provider as Parameters<typeof setProviderKey>[0], key);
      }
      if (unreadable) addToast(t('apiKey.reloadFailed'), 'error');
      setKeyReady(true);
    });
  };

  if (!keyReady) {
    return (
      <WorkspaceFrame>
        <MasterPasswordModal onSuccess={handleMasterPasswordSuccess} />
      </WorkspaceFrame>
    );
  }

  return (
    <>
    <WorkspaceFrame>

      <div className="relative z-10 mx-auto max-w-[92rem] px-4 pb-8 sm:px-6">
        <header className="workspace-masthead">
          <div className="workspace-brand">
            <svg className="workspace-brand-mark" aria-hidden="true" viewBox="0 0 32 32" fill="none">
              <path d="M8 6h11l5 5v15H8zM19 6v6h5M12 16h8m-8 4h5" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            <h1>{APP_NAME}</h1>
          </div>
          <div className="flex items-center gap-3">
            <p className="workspace-masthead-label">{t('app.workspace')}</p>
            <button type="button" className="workspace-theme" aria-label={t('app.darkTheme')} aria-pressed={isDark} onClick={toggleTheme}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                {isDark
                  ? <path d="M20.6 15A8.2 8.2 0 0 1 9 3.4 8.7 8.7 0 1 0 20.6 15Z" />
                  : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" strokeLinecap="round" /></>}
              </svg>
            </button>
          </div>
        </header>

        {db.error ? (
          <div className="text-center py-20" role="alert" aria-live="assertive">
            <div className="text-4xl mb-4">⚠️</div>
            <h2 className="text-lg font-medium text-red-600 dark:text-red-400 mb-2">{t('errors.databaseError')}</h2>
            <p className="text-sm text-gray-500 mb-4">{db.error}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-gray-100 dark:bg-white/10 border border-gray-200 dark:border-white/20 rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/20 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              {t('common.retry')}
            </button>
          </div>
        ) : db.isDbReady ? (
          <UseCasesProvider>
            {db.writeError && (
              <p role="alert" className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
                {db.writeError}
              </p>
            )}
            <AppContent db={db} toggleTheme={toggleTheme} />
          </UseCasesProvider>
        ) : (
          <div className="space-y-4" role="status" aria-live="polite" aria-label={t('errors.loadingDatabase')}>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}
      </div>
      <footer className="relative z-10 text-center pb-8 text-xs text-gray-600 dark:text-gray-400">
        {APP_FOOTER}
      </footer>
    </WorkspaceFrame>
    {showApiKeyInput && (
      <LazySuspense>
        <ApiKeyModal onClose={() => setShowApiKeyInput(false)} />
      </LazySuspense>
    )}
    <LazySuspense>
      <CommandPalette
        commands={[
          { id: 'api-key', label: t('commandPalette.setApiKey'), description: t('commandPalette.setApiKeyDesc'), category: t('commandPalette.categorySettings'), action: () => setShowApiKeyInput(true), icon: '🔑' },
          { id: 'shortcuts', label: t('shortcuts.showShortcuts'), description: 'Ctrl+/', category: t('commandPalette.categorySettings'), action: () => setShowShortcuts(true), icon: '⌨' },
          { id: 'reset', label: t('commandPalette.resetTask'), description: t('commandPalette.resetTaskDesc'), category: t('commandPalette.categoryTask'), action: () => window.dispatchEvent(new CustomEvent('reset-task')), icon: '↺' },
          { id: 'execute', label: t('commandPalette.executeTask'), description: t('commandPalette.executeTaskDesc'), category: t('commandPalette.categoryTask'), action: () => window.dispatchEvent(new CustomEvent('execute-task')), icon: '🚀' },
          { id: 'copy', label: t('commandPalette.copyOutput'), description: t('commandPalette.copyOutputDesc'), category: t('commandPalette.categoryTask'), action: () => window.dispatchEvent(new CustomEvent('copy-output')), icon: '📋' },
        ]}
        open={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
      />
    </LazySuspense>
    {showShortcuts && (
      <LazySuspense>
        <KeyboardShortcutsModal onClose={() => setShowShortcuts(false)} />
      </LazySuspense>
    )}
    </>
  );
}
