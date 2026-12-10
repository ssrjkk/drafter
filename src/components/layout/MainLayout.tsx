/** Document workspace, with a reversible view that hides the project rail. */
import { useEffect, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import { t } from '../../lib/i18n';

interface MainLayoutProps {
  sidebar: ReactNode;
  projectName: string | null;
  main: ReactNode;
}

const FOCUS_KEY = 'drafter-workspace-focus';
function readFocus() {
  try { return localStorage.getItem(FOCUS_KEY) === '1'; } catch { return false; }
}

function focusSection(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: 'start' });
}

function isModified(event: MouseEvent<HTMLAnchorElement>) {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

export function MainLayout({ sidebar, main, projectName }: MainLayoutProps) {
  const projectRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const jumpPending = useRef(false);
  const [focusOnly, setFocusOnly] = useState(readFocus);
  const applyFocus = (enabled: boolean) => {
    setFocusOnly(enabled);
    try { localStorage.setItem(FOCUS_KEY, enabled ? '1' : '0'); } catch { /* The view still works for this visit. */ }
  };
  useEffect(() => {
    if (!focusOnly && jumpPending.current) {
      jumpPending.current = false;
      focusSection(projectRef.current);
    }
  }, [focusOnly]);

  return (
    <div className="workspace-layout" data-focus={focusOnly}>
      <main id="main-content" ref={mainRef} tabIndex={-1} className="workspace-main min-w-0">
        <div className="desk-context">
          <span className="desk-context-label">{t('project.currentScope')}</span>
          <a className="desk-context-jump" href="#workspace-projects" aria-controls="workspace-projects" onClick={event => {
            if (isModified(event)) return;
            event.preventDefault();
            if (focusOnly) {
              jumpPending.current = true;
              applyFocus(false);
            } else focusSection(projectRef.current);
          }}>
            <span className="truncate" title={projectName ?? undefined}>{projectName ?? t('project.personal')}</span>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <path d="M4 8h8M9 5l3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-only"> · {t('project.manage')}</span>
          </a>
          <button type="button" className="desk-focus" aria-pressed={focusOnly} aria-controls="workspace-projects"
            aria-label={t('app.focusMode')} title={t('app.focusMode')} onClick={() => applyFocus(!focusOnly)}>
            <svg width="17" height="17" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <rect x="2.4" y="3.5" width="13.2" height="11" rx="1.2" />
              {focusOnly ? <path d="M6 9h6m-3-3 3 3-3 3" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M6.7 4v10" />}
            </svg>
            <span>{t('app.focusShort')}</span>
          </button>
        </div>
        {main}
      </main>
      <aside id="workspace-projects" ref={projectRef} tabIndex={-1} hidden={focusOnly}
        aria-label={t('project.manage')} className="min-w-0 space-y-4 workspace-rail">
        <a className="desk-return workspace-inline-button" href="#main-content" onClick={event => {
          if (isModified(event)) return;
          event.preventDefault();
          focusSection(mainRef.current);
        }}>{t('project.backToWork')}</a>
        {sidebar}
      </aside>
    </div>
  );
}
