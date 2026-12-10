/**
 * Task type selector with search and categories
 * @module TaskSelector
 * @author ssrjkk
 */

import { useState, useMemo } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { GlassCard } from '../ui';
import { TASK_TYPES, TASK_CATEGORIES, type TaskCategory, type TaskType } from '../../config';
import { t } from '../../lib/i18n';

interface TaskSelectorProps {
  selectedTask: string | null;
  onSelect: (taskId: string) => void;
  searchRef?: RefObject<HTMLInputElement | null>;
}

export function TaskSelector({ selectedTask, onSelect, searchRef }: TaskSelectorProps) {
  const [activeCategory, setActiveCategory] = useState<TaskCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const categoryLabels: Record<TaskCategory, string> = {
    all: t('task.categories.all'),
    generate: t('task.categories.generate'),
    analyze: t('task.categories.analyze'),
    review: t('task.categories.review'),
    setup: t('task.categories.setup'),
  };

  const filteredTasks = useMemo(() => {
    return TASK_TYPES.filter((task) => {
      const matchesCategory = activeCategory === 'all' || task.category === activeCategory;
      const matchesSearch = searchQuery === '' || 
        task.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        task.id.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [activeCategory, searchQuery]);

  return (
    <GlassCard className="p-4">
      <div className="space-y-3">
        <div className="relative">
          <input
            ref={searchRef}
            type="text"
            placeholder={t('task.search')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label={t('task.searchLabel')}
            className="w-full rounded-md border border-(--workspace-border) bg-(--workspace-background) px-3 py-2 pl-9 pr-9 text-sm text-gray-900 placeholder:text-gray-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-gray-100 dark:placeholder:text-gray-400"
          />
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600 dark:text-gray-400">
            <circle cx="8.5" cy="8.5" r="5" />
            <path d="m12.5 12.5 4 4" strokeLinecap="round" />
          </svg>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
              aria-label={t('task.clearSearch')}
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex gap-1 overflow-x-auto px-1 py-1">
          {TASK_CATEGORIES.map((category) => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                activeCategory === category
                  ? 'border-indigo-600/40 bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                  : 'border-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-gray-200'
              }`}
            >
              <span>{categoryLabels[category]}</span>
            </button>
          ))}
        </div>

        {filteredTasks.length === 0 ? (
          <div className="text-center py-8 text-gray-600 dark:text-gray-400 text-sm">
          {t('task.noModules', { query: searchQuery })}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
            {filteredTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isSelected={selectedTask === task.id}
                onClick={() => onSelect(task.id)}
              />
            ))}
          </div>
        )}
      </div>
    </GlassCard>
  );
}

interface TaskCardProps {
  task: TaskType;
  isSelected: boolean;
  onClick: () => void;
}

function TaskCard({ task, isSelected, onClick }: TaskCardProps) {
  return (
    <div
      onClick={onClick}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={t('task.selectTask', { label: task.label })}
      aria-pressed={isSelected}
      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
        isSelected
          ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
          : 'border-(--workspace-border) text-gray-800 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-white/5'
      }`}
    >
      {isSelected && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-700 dark:bg-indigo-300" />}
      <span className="min-w-0 break-words">{task.label}</span>
    </div>
  );
}
