/**
 * Tab navigation component
 * @module Tabs
 * @author ssrjkk
 */

import { useId, createContext, useContext, useCallback } from 'react';
import type { ReactNode, KeyboardEvent } from 'react';

interface Tab {
  id: string;
  label: string;
  icon?: string;
  badge?: string | number;
  accentColor?: string;
}

interface TabsProps {
  tabs: Tab[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  variant?: 'pills' | 'line';
  children?: ReactNode;
  actions?: ReactNode;
}

const TabsContext = createContext<string>('');

const accentColorMap: Record<string, { active: string; border: string }> = {
  indigo: { active: 'bg-indigo-500/20 text-indigo-800 dark:text-indigo-200', border: 'border-indigo-500/30' },
  purple: { active: 'bg-purple-500/20 text-purple-800 dark:text-purple-200', border: 'border-purple-500/30' },
  blue: { active: 'bg-blue-500/20 text-blue-800 dark:text-blue-200', border: 'border-blue-500/30' },
  emerald: { active: 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200', border: 'border-emerald-500/30' },
  green: { active: 'bg-green-500/20 text-green-800 dark:text-green-200', border: 'border-green-500/30' },
  amber: { active: 'bg-amber-500/20 text-amber-800 dark:text-amber-200', border: 'border-amber-500/30' },
  red: { active: 'bg-red-500/20 text-red-800 dark:text-red-200', border: 'border-red-500/30' },
};

function getAccentClasses(color?: string) {
  if (!color) return 'bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 border border-indigo-500/30';
  const map = accentColorMap[color];
  return map ? `${map.active} ${map.border}` : 'bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 border border-indigo-500/30';
}

export function Tabs({ tabs, activeTab, onChange, className = '', variant = 'pills', children, actions }: TabsProps) {
  const groupId = useId();

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const currentIndex = tabs.findIndex((t) => t.id === activeTab);
      let nextIndex = currentIndex;

      if (e.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % tabs.length;
      } else if (e.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else if (e.key === 'Home') {
        nextIndex = 0;
      } else if (e.key === 'End') {
        nextIndex = tabs.length - 1;
      } else {
        return;
      }

      e.preventDefault();
      const next = tabs[nextIndex];
      if (next) {
        onChange(next.id);
        e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[nextIndex]?.focus();
      }
    },
    [tabs, activeTab, onChange],
  );

  const tabList = (
      <div
        role="tablist"
        onKeyDown={handleKeyDown}
        className={`${variant === 'line' ? 'workspace-tabs' : 'flex items-center gap-1 p-1 bg-gray-100 dark:bg-white/5 rounded-lg'} ${className}`}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const panelId = `${groupId}-panel-${tab.id}`;
          const tabIdAttr = `${groupId}-tab-${tab.id}`;

          return (
            <button
              key={tab.id}
              id={tabIdAttr}
              role="tab"
              aria-selected={isActive}
              aria-controls={panelId}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={variant === 'line' ? 'workspace-tab' : `flex-1 flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                isActive ? getAccentClasses(tab.accentColor) : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              {tab.icon && <span aria-hidden="true">{tab.icon}</span>}
              {tab.label}
              {tab.badge !== undefined && (
                <span className="px-1.5 py-0.5 text-xs bg-gray-200 dark:bg-white/10 rounded-full">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
  );

  return (
    <TabsContext.Provider value={groupId}>
      {actions ? <div className="workspace-navigation">{tabList}{actions}</div> : tabList}
      {children}
    </TabsContext.Provider>
  );
}

interface TabPanelProps {
  tabId: string;
  activeTab: string;
  children: ReactNode;
  className?: string;
}

export function TabPanel({ tabId, activeTab, children, className = '' }: TabPanelProps) {
  const groupId = useContext(TabsContext);
  const panelId = `${groupId}-panel-${tabId}`;
  const tabIdAttr = `${groupId}-tab-${tabId}`;

  if (activeTab !== tabId) return null;

  return (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={tabIdAttr}
      tabIndex={0}
      className={className}
    >
      {children}
    </div>
  );
}
