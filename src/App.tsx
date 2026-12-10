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
import { FadeIn } from './components/ui/Transitions';
import { useDatabase } from './hooks/useDatabase';
import { useAppLifecycle } from './hooks/useAppLifecycle';
import { loadApiKey } from './lib';
import { ErrorService } from './lib/errorService';
import { keyManager } from './lib/keyManagement';
import { sanitizeErrorForDisplay } from './lib/utils';
import { UseCasesProvider } from './presentation';
import { useAppStore } from './store/useAppStore';
import { APP_NAME, APP_HEADER_SUBTITLE, APP_HEADER_BYLINE, APP_FOOTER } from './lib/constants';
import { t } from './lib/i18n';
import { LazySuspense } from './components/features/LazyComponents';

const ApiKeyModal = lazy(() => import('./components/modals/ApiKeyModal').then(m => ({ default: m.ApiKeyModal })));
const CommandPalette = lazy(() => import('./components/ui/CommandPalette').then(m => ({ default: m.CommandPalette })));
const KeyboardShortcutsModal = lazy(() => import('./components/ui/KeyboardShortcutsModal').then(m => ({ default: m.KeyboardShortcutsModal })));

function GradientWrapper({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 transition-colors duration-300">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-teal-100/30 via-transparent to-transparent dark:from-teal-900/15 dark:via-transparent dark:to-transparent" />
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
  const setApiKey = useAppStore((s) => s.setApiKey);
  const setShowApiKeyInput = useAppStore((s) => s.setShowApiKeyInput);
  const db = useDatabase();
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
    setKeyReady(true);
    loadApiKey().then((decrypted) => {
      if (decrypted) setApiKey(decrypted);
    }).catch((err) => {
      ErrorService.report('DECRYPT', `post-master-load: ${err instanceof Error ? err.message : String(err)}`);
    });
  };

  if (!keyReady) {
    return (
      <GradientWrapper>
        <MasterPasswordModal onSuccess={handleMasterPasswordSuccess} />
      </GradientWrapper>
    );
  }

  return (
    <>
    <GradientWrapper>

      <div className="relative z-10 max-w-7xl mx-auto px-4 py-8">
        <FadeIn delay={0} className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold text-stone-800 dark:text-teal-100 bg-clip-text text-transparent mb-2">
            {APP_NAME}
          </h1>
          <p className="text-gray-600 dark:text-gray-400">{APP_HEADER_SUBTITLE}</p>
          <p className="text-gray-500 dark:text-gray-600 text-xs mt-1">{APP_HEADER_BYLINE}</p>
        </FadeIn>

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
            <AppContent db={db} />
          </UseCasesProvider>
        ) : (
          <div className="space-y-4" role="status" aria-live="polite" aria-label={t('errors.loadingDatabase')}>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}
      </div>
      <footer className="relative z-10 text-center pb-8 text-xs text-gray-600">
        {APP_FOOTER}
      </footer>
    </GradientWrapper>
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
