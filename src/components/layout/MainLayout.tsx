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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <main id="main-content" tabIndex={-1} className="min-w-0 space-y-6 lg:col-span-9 lg:col-start-4 lg:row-start-1">
        {main}
      </main>
      <aside className="min-w-0 space-y-4 workspace-rail lg:col-span-3 lg:col-start-1 lg:row-start-1">
        {sidebar}
      </aside>
    </div>
  );
}
