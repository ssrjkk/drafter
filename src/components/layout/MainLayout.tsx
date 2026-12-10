/**
 * Main layout with sidebar
 * @module MainLayout
 * @author ssrjkk
 */

import { useRef, type ReactNode, type MouseEvent } from 'react';
import { t } from '../../lib/i18n';

interface MainLayoutProps {
  sidebar: ReactNode;
  projectName: string | null;
  main: ReactNode;
}

export function MainLayout({ sidebar, main, projectName }: MainLayoutProps) {
  const projectRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const jump = (event: MouseEvent<HTMLAnchorElement>, element: HTMLElement | null) => {
    if (!element || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'start' });
  };
  return (
    <div className="workspace-layout">
      <main id="main-content" ref={mainRef} tabIndex={-1} className="workspace-main min-w-0">
        <div className="desk-context">
          <span className="desk-context-label">{t('project.currentScope')}</span>
          <a className="desk-context-jump" href="#workspace-projects" onClick={event => jump(event, projectRef.current)}>
            <span className="truncate" title={projectName ?? undefined}>{projectName ?? t('project.personal')}</span>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <path d="M4 8h8M9 5l3 3-3 3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-only"> · {t('project.manage')}</span>
          </a>
        </div>
        {main}
      </main>
      <aside id="workspace-projects" ref={projectRef} tabIndex={-1}
        aria-label={t('project.manage')} className="min-w-0 space-y-4 workspace-rail">
        <a className="desk-return workspace-inline-button" href="#main-content" onClick={event => jump(event, mainRef.current)}>{t('project.backToWork')}</a>
        {sidebar}
      </aside>
    </div>
  );
}
