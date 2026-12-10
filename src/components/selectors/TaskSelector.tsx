/** A compact task index: categories organize work, rows describe the result. */
import { useState, useId } from 'react';
import type { RefObject } from 'react';
import { TASK_TYPES, TASK_CATEGORIES, type TaskCategory } from '../../config';
import { t } from '../../lib/i18n';
import { taskLibraryCopy } from './taskLibraryCopy';

interface TaskSelectorProps {
  selectedTask: string | null;
  onSelect: (taskId: string) => void;
  searchRef?: RefObject<HTMLInputElement | null>;
}

export function TaskSelector({ selectedTask, onSelect, searchRef }: TaskSelectorProps) {
  const [activeCategory, setActiveCategory] = useState<TaskCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const groupId = useId();
  const query = searchQuery.trim().toLocaleLowerCase();
  const rows = TASK_TYPES.map(task => ({ task, copy: taskLibraryCopy(task) })).filter(({ task, copy }) =>
    (activeCategory === 'all' || task.category === activeCategory)
    && (!query || [task.id.replace(/_/g, ' '), task.label, ...copy].some(value => value.toLocaleLowerCase().includes(query))));
  const groups = TASK_CATEGORIES.filter(category => category !== 'all')
    .map(category => ({ category, tasks: rows.filter(row => row.task.category === category) }))
    .filter(group => group.tasks.length > 0);

  return (
    <div className="task-index">
      <div className="task-index-tools">
        <div className="task-index-search">
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="8.5" cy="8.5" r="5" />
            <path d="m12.5 12.5 4 4" strokeLinecap="round" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            placeholder={t('task.search')}
            value={searchQuery}
            onChange={event => setSearchQuery(event.target.value)}
            aria-label={t('task.searchLabel')}
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} aria-label={t('task.clearSearch')}>
              <span aria-hidden="true">×</span>
            </button>
          )}
        </div>
        <div className="task-index-filters">
          {TASK_CATEGORIES.map(category => (
            <button key={category} type="button" aria-pressed={activeCategory === category}
              onClick={() => setActiveCategory(category)}>
              {t(`task.categories.${category}`)}
            </button>
          ))}
        </div>
      </div>
      {groups.length === 0 ? (
        <p className="task-index-empty" role="status">{t('task.noModules', { query: searchQuery })}</p>
      ) : (
        <div className="task-index-groups" data-multiple={groups.length > 1}>
          {groups.map(({ category, tasks }) => (
            <section key={category} className="min-w-0" aria-labelledby={`${groupId}-${category}`}>
              <h3 id={`${groupId}-${category}`} className="task-index-group">
                <span>{t(`task.categories.${category}`)}</span>
                <span aria-hidden="true">{tasks.length}</span>
              </h3>
              <ul className="task-index-list">
                {tasks.map(({ task, copy: [label, description] }) => (
                  <li key={task.id}>
                    <button type="button" className="task-index-row"
                      aria-label={t('task.selectTask', { label })}
                      aria-describedby={`${groupId}-${task.id}-desc`}
                      aria-pressed={selectedTask === task.id}
                      onClick={() => onSelect(task.id)}>
                      <span className="task-index-row-copy">
                        <span className="task-index-row-title">{label}</span>
                        <span id={`${groupId}-${task.id}-desc`} className="task-index-row-desc">{description}</span>
                      </span>
                      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4">
                        <path d="M4 10h11m-4-4 4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
