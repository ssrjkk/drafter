/**
 * Main layout with sidebar
 * @module MainLayout
 * @author ssrjkk
 */

import type { ReactNode } from 'react';

interface MainLayoutProps {
  sidebar: ReactNode;
  main: ReactNode;
}

export function MainLayout({ sidebar, main }: MainLayoutProps) {
  return (
    <div className="workspace-layout">
      <main id="main-content" tabIndex={-1} className="workspace-main min-w-0">
        {main}
      </main>
      <aside className="min-w-0 space-y-4 workspace-rail">
        {sidebar}
      </aside>
    </div>
  );
}
