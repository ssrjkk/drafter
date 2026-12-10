import { useId, useRef, useState, type ReactNode } from 'react';
import { getLocale } from '../../lib/i18n';
import { copyToClipboard } from '../../lib/utils';
import type { TestCaseEntry } from '../../lib/testCaseDocument';

const copy = {
  en: { search: 'Find a test case', empty: 'No test cases match this search.', showing: 'Cases', steps: 'Steps', expected: 'Expected result',
    action: 'Copy case', copied: 'Copied', failed: 'Could not copy', plain: 'Original response', structured: 'Browse test cases',
    fields: { Priority: 'Priority', Type: 'Type', Requirement: 'Requirement', Preconditions: 'Preconditions', 'Test data': 'Test data' } },
  ru: { search: 'Найти тест-кейс', empty: 'По этому запросу ничего не найдено.', showing: 'Проверки', steps: 'Шаги', expected: 'Ожидаемый результат',
    action: 'Скопировать тест-кейс', copied: 'Скопировано', failed: 'Не удалось скопировать', plain: 'Исходный ответ', structured: 'К списку тест-кейсов',
    fields: { Priority: 'Приоритет', Type: 'Тип', Requirement: 'Требование', Preconditions: 'Предусловия', 'Test data': 'Тестовые данные' } },
  uk: { search: 'Знайти тест-кейс', empty: 'За цим запитом нічого не знайдено.', showing: 'Перевірки', steps: 'Кроки', expected: 'Очікуваний результат',
    action: 'Скопіювати тест-кейс', copied: 'Скопійовано', failed: 'Не вдалося скопіювати', plain: 'Початкова відповідь', structured: 'До списку тест-кейсів',
    fields: { Priority: 'Пріоритет', Type: 'Тип', Requirement: 'Вимога', Preconditions: 'Передумови', 'Test data': 'Тестові дані' } },
};

export function TestCaseResults({ cases, raw }: { cases: TestCaseEntry[]; raw: ReactNode }) {
  const locale = getLocale();
  const labels = copy[locale];
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [plain, setPlain] = useState(false);
  const [status, setStatus] = useState('');
  const copyVersion = useRef(0);
  const terms = query.toLocaleLowerCase(locale).trim().split(/\s+/).filter(Boolean);
  const visible = cases.filter(entry => {
    const text = entry.raw.toLocaleLowerCase(locale);
    return terms.every(term => text.includes(term));
  });

  return (
    <div className="case-results space-y-3">
      <button type="button" className="workspace-quiet-button" onClick={() => setPlain(prev => !prev)}>
        {plain ? labels.structured : labels.plain}
      </button>
      {plain ? raw : <>
        <label className="block text-sm font-bold" htmlFor={searchId}>{labels.search}</label>
        <input className="case-search" id={searchId} type="search" value={query} maxLength={160} onChange={event => setQuery(event.target.value)} />
        <p role="status" className="text-sm text-(--workspace-muted)">
          {labels.showing}: {visible.length} / {cases.length}{!visible.length ? `. ${labels.empty}` : ''}
        </p>
        <ul className="case-list">
          {visible.map(entry => (
            <li key={entry.id}>
              <details className="case-entry">
                <summary>
                  <code>{entry.id}</code><span>{entry.title}</span>
                  {entry.fields.Priority && <span className="case-priority">{entry.fields.Priority}</span>}
                </summary>
                <div className="case-body space-y-3">
                  <dl className="case-fields">
                    {(Object.keys(entry.fields) as (keyof TestCaseEntry['fields'])[]).filter(field => field !== 'Priority').map(field => (
                      <div key={field}><dt>{labels.fields[field]}</dt><dd>{entry.fields[field]}</dd></div>
                    ))}
                    <div className="case-main-field"><dt>{labels.steps}</dt><dd><ol className="list-decimal ps-5">{entry.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></dd></div>
                    <div className="case-main-field"><dt>{labels.expected}</dt><dd>{entry.expected}</dd></div>
                  </dl>
                  <button type="button" className="workspace-quiet-button" aria-label={`${labels.action} ${entry.id}`} onClick={async () => {
                    const version = ++copyVersion.current;
                    setStatus('');
                    const success = await copyToClipboard(entry.raw);
                    if (version === copyVersion.current) setStatus(`${entry.id}: ${success ? labels.copied : labels.failed}`);
                  }}>{labels.action}</button>
                </div>
              </details>
            </li>
          ))}
        </ul>
        <div className="text-sm text-(--workspace-muted)" role="status">{status}</div>
      </>}
    </div>
  );
}
