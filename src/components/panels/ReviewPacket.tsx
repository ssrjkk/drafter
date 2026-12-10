import { useId, useState } from 'react';
import { getLocale, type Locale } from '../../lib/i18n';
import { compareRequirements, type ReviewRow } from '../../lib/requirementsReview';
import { reviewCopy } from './requirementsReviewCopy';

const copy: Record<Locale, {
  example: string; title: string; introduction: string; changes: string; before: string;
  after: string; note: string; missing: string; start: string; tools: string;
}> = {
  en: {
    example: 'Sample review · Delivery', title: 'The delivery cutoff moved',
    introduction: 'The requirement changed. Which checks need another look?',
    changes: 'Requirements in this review', before: 'Before', after: 'After', note: 'QA note',
    missing: 'Not in this version', start: 'Review my requirements', tools: 'Other QA tools',
  },
  ru: {
    example: 'Пример разбора · Доставка', title: 'Изменились правила переноса доставки',
    introduction: 'Что в требованиях поменялось и какие проверки нужно пересмотреть?',
    changes: 'Требования в этом разборе', before: 'Было', after: 'Стало', note: 'Заметка QA',
    missing: 'В этой версии нет', start: 'Разобрать свои требования', tools: 'Другие инструменты QA',
  },
  uk: {
    example: 'Приклад розбору · Доставка', title: 'Змінилися правила перенесення доставки',
    introduction: 'Що змінилося у вимогах і які перевірки треба переглянути?',
    changes: 'Вимоги в цьому розборі', before: 'Було', after: 'Стало', note: 'Нотатка QA',
    missing: 'У цій версії немає', start: 'Розібрати свої вимоги', tools: 'Інші інструменти QA',
  },
};

function changedRange(before: string, after: string) {
  const left = Array.from(before);
  const right = Array.from(after);
  let start = 0;
  const shorter = Math.min(left.length, right.length);
  while (start < shorter && left[start] === right[start]) start++;
  let tail = 0;
  while (tail < shorter - start && left[left.length - 1 - tail] === right[right.length - 1 - tail]) tail++;
  return { start, tail };
}

function ChangedText({ value, start, tail }: { value: string; start: number; tail: number }) {
  const chars = Array.from(value);
  const end = chars.length - tail;
  return <>{chars.slice(0, start).join('')}{end > start && <mark>{chars.slice(start, end).join('')}</mark>}{chars.slice(end).join('')}</>;
}

export function ReviewInspector({ rows }: { rows: ReviewRow[] }) {
  const locale = getLocale();
  const labels = copy[locale];
  const review = reviewCopy[locale];
  const ordered = [...rows].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const [activeId, setActiveId] = useState<string | null>(null);
  const detailId = useId();
  const selected = ordered.find(row => row.id === activeId) ?? ordered.find(row => row.status === 'changed')
    ?? ordered[0];
  if (!selected) return null;
  const range = selected.status === 'changed' && selected.previous !== undefined && selected.next !== undefined
    ? changedRange(selected.previous, selected.next) : null;

  return (
      <div className="review-packet-body">
        <ul className="review-packet-index" aria-label={labels.changes}>
          {ordered.map(row => (
            <li key={row.id}>
              <button type="button" aria-pressed={row.id === selected.id} aria-controls={detailId}
                onClick={() => setActiveId(row.id)}>
                <code>{row.id}</code><span>{review.status[row.status]}</span>
              </button>
            </li>
          ))}
        </ul>
        <div id={detailId} className="review-packet-detail" aria-live="polite">
          <p className="review-packet-current"><code>{selected.id}</code> <span>{review.status[selected.status]}</span></p>
          <dl className="review-packet-versions">
            <div data-version="before">
              <dt>{labels.before}</dt>
              <dd>{selected.previous === undefined ? <em>{labels.missing}</em> : range
                ? <ChangedText value={selected.previous} {...range} /> : selected.previous}</dd>
            </div>
            <div data-version="after">
              <dt>{labels.after}</dt>
              <dd>{selected.next === undefined ? <em>{labels.missing}</em> : range
                ? <ChangedText value={selected.next} {...range} /> : selected.next}</dd>
            </div>
          </dl>
          {selected.note && <p className="review-packet-note"><strong>{labels.note}</strong> {selected.note}</p>}
        </div>
      </div>
  );
}

/** The sample runs through the same comparison engine and inspector as a real review. */
export function ReviewPacket({ onStart, onBrowse }: { onStart: () => void; onBrowse: () => void }) {
  const locale = getLocale();
  const labels = copy[locale];
  const { rows } = compareRequirements(reviewCopy[locale].sample);
  const titleId = useId();
  return (
    <section className="review-packet" aria-labelledby={titleId}>
      <header className="review-packet-heading">
        <p className="review-packet-kicker">{labels.example}</p>
        <h2 id={titleId}>{labels.title}</h2>
        <p className="review-packet-intro">{labels.introduction}</p>
      </header>
      <ReviewInspector rows={rows} />
      <footer className="review-packet-actions">
        <button type="button" className="review-packet-start" onClick={onStart}>{labels.start}
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M4 10h11m-4-4 4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className="review-packet-tools" onClick={onBrowse}>{labels.tools}<span aria-hidden="true">↓</span></button>
      </footer>
    </section>
  );
}
