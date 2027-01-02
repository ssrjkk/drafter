/** Chronological list of saved project runs. */
import { useState, useMemo, useId, memo } from 'react';
import type { Session } from '../../domain/entities/Session';
import { getLocale, t } from '../../lib/i18n';
import { parseTaskTimestamp } from '../../lib/taskTimestamp';
import { taskDisplayName } from '../selectors/taskLibraryCopy';

interface SessionHistoryProps {
  sessions: Session[];
  onLoadSession: (session: Session) => void;
  onClearHistory?: () => void;
}

function truncate(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, length)}…`;
}

function formatTime(value: string): string {
  const date = new Date(parseTaskTimestamp(value));
  if (!Number.isFinite(date.getTime())) return value;
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes === 0) return t('history.justNow');
  if (minutes < 60) return t('history.minutesAgo', { count: String(minutes) });
  if (minutes < 1440) return t('history.hoursAgo', { count: String(Math.floor(minutes / 60)) });
  if (minutes < 10_080) return t('history.daysAgo', { count: String(Math.floor(minutes / 1440)) });
  return new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' }).format(date);
}

export const SessionHistory = memo(function SessionHistory({ sessions, onLoadSession, onClearHistory }: SessionHistoryProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const heading = useId();
  const locale = getLocale();
  const rows = useMemo(() => {
    const find = query.trim().toLocaleLowerCase(locale);
    const occurrences = new Map<string, number>();
    return sessions.map((session, index) => {
      // A timestamp and list offset are not identity: SQLite stores seconds,
      // and another tab may prepend a run in that same second.
      const identity = session.id === undefined
        ? `legacy:${JSON.stringify([session.created_at, session.task_type, session.context, session.output])}`
        : `task:${session.id}`;
      const occurrence = occurrences.get(identity) ?? 0;
      occurrences.set(identity, occurrence + 1);
      return { session, key: `${identity}:${occurrence}`, index, task: taskDisplayName(session.task_type) };
    }).filter(({ session, task }) =>
      !find || [session.context, session.output, session.task_type, task].some(text => text.toLocaleLowerCase(locale).includes(find)));
  }, [sessions, query, locale]);

  if (!sessions.length) return (
    <section className="workspace-paper space-y-2" aria-labelledby={heading}>
      <h2 id={heading} className="workspace-pane-title">{t('history.emptyTitle')}</h2>
      <p className="text-sm text-(--workspace-muted)">{t('history.emptyDescription')}</p>
    </section>
  );

  return (
    <section className="workspace-paper space-y-4" aria-labelledby={heading}>
      <header className="workspace-document-head">
        <div className="flex items-baseline gap-2">
          <h2 id={heading} className="workspace-pane-title">{t('history.title')}</h2>
          <span className="text-xs tabular-nums text-(--workspace-muted)">{rows.length} / {sessions.length}</span>
        </div>
        {onClearHistory && (
          <button type="button" className="workspace-quiet-button" aria-label={t('history.clearAllLabel')}
            onClick={() => { if (window.confirm(t('history.confirmClear'))) onClearHistory(); }}>
            {t('history.clearAll')}
          </button>
        )}
      </header>
      <div className="task-index-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 5 5" />
        </svg>
        <input type="search" className="workspace-field journal-search" aria-label={t('history.searchLabel')}
          placeholder={t('history.searchPlaceholder')} value={query} onChange={event => setQuery(event.target.value)} />
      </div>

      {rows.length ? <ul>
        {rows.map(({ session, key, index, task }) => {
          const id = `${heading}-run-${session.id === undefined ? `legacy-${index}` : `task-${session.id}`}`;
          const isExpanded = expanded === key;
          return (
            <li className="journal-row" key={key}>
              <button className="journal-open" type="button" aria-controls={id} aria-expanded={isExpanded}
                onClick={() => setExpanded(isExpanded ? null : key)}>
                <span className="min-w-0">
                  <span className="block text-sm font-bold wrap-anywhere">{task}</span>
                  <span className="block text-sm text-(--workspace-muted) line-clamp-2 wrap-anywhere">{truncate(session.context, 110)}</span>
                </span>
                <time dateTime={session.created_at}>{formatTime(session.created_at)}</time>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                  <path d="m4 6 4 4 4-4" />
                </svg>
              </button>
              <div id={id} className="journal-preview space-y-3" hidden={!isExpanded}>
                {isExpanded && <>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <dt className="text-sm font-bold">{t('history.context')}</dt>
                      <dd><p className="text-sm">{truncate(session.context, 600)}</p></dd>
                    </div>
                    <div>
                      <dt className="text-sm font-bold">{t('history.output')}</dt>
                      <dd><p className="text-sm">{truncate(session.output, 600)}</p></dd>
                    </div>
                  </dl>
                  <button type="button" className="workspace-quiet-button" onClick={() => onLoadSession(session)}>
                    {t('history.loadSession')}
                  </button>
                </>}
              </div>
            </li>
          );
        })}
      </ul> : <p className="text-sm text-(--workspace-muted)" role="status">{t('history.noResults', { query })}</p>}
    </section>
  );
});
