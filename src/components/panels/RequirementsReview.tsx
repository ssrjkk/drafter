import { useId, useMemo, useRef, useState } from 'react';
import { getLocale } from '../../lib/i18n';
import { copyToClipboard } from '../../lib/utils';
import { compareRequirements, EMPTY_REVIEW, MAX_REVIEW_INPUT, parseReviewDraft, type ReviewDraft, type ReviewSource } from '../../lib/requirementsReview';
import { reviewCopy } from './requirementsReviewCopy';

const fields: ReviewSource[] = ['previous', 'next', 'notes'];
const quietButton = 'inline-flex min-h-10 items-center rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50 dark:border-white/20 dark:text-gray-100 dark:hover:bg-white/10';
const fieldClass = 'w-full resize-y rounded-md border border-gray-300 bg-white p-2.5 text-sm text-gray-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-white/20 dark:bg-black/15 dark:text-gray-100';

function initialDraft(storageKey: string) {
  try {
    const raw = localStorage.getItem(storageKey);
    return { draft: parseReviewDraft(raw), raw, failed: false };
  } catch {
    return { draft: EMPTY_REVIEW, raw: null, failed: true };
  }
}

export function RequirementsReview({ projectId }: { projectId?: number | null }) {
  const storageKey = `drafter-review-v1:${projectId ?? 'standalone'}`;
  return <ReviewPanel key={storageKey} storageKey={storageKey} />;
}

function ReviewPanel({ storageKey }: { storageKey: string }) {
  const labels = reviewCopy[getLocale()];
  const helpId = useId();
  const [restored] = useState(() => initialDraft(storageKey));
  const [draft, setDraft] = useState(restored.draft);
  const [saveFailed, setSaveFailed] = useState(restored.failed);
  const savedRaw = useRef(restored.raw);
  const [demo, setDemo] = useState<ReviewDraft | null>(null);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed' | null>(null);
  const active = demo ?? draft;
  const result = useMemo(() => compareRequirements(active), [active]);
  const toggleDemo = () => {
    setCopyStatus(null);
    setDemo(demo ? null : labels.sample);
  };
  const update = (field: ReviewSource, value: string) => {
    setCopyStatus(null);
    const next = { ...active, [field]: value };
    if (demo) {
      setDemo(next);
      return;
    }
    setDraft(next);
    try {
      // Prevent an outdated tab from overwriting a newer draft. localStorage
      // cannot provide a cross-tab transaction; this checks the last read.
      if (localStorage.getItem(storageKey) !== savedRaw.current) throw new Error('Draft changed');
      const encoded = JSON.stringify({ ...next, version: 1 });
      localStorage.setItem(storageKey, encoded);
      savedRaw.current = encoded;
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };
  const textOfDraft = () => fields.map(field => `${labels.labels[field]}\n${draft[field]}`).join('\n\n');
  const exportReview = async (text: string) => {
    setCopyStatus(await copyToClipboard(text) ? 'copied' : 'failed');
  };
  const reloadDraft = () => {
    const saved = initialDraft(storageKey);
    if (saved.failed) return;
    savedRaw.current = saved.raw;
    setDraft(saved.draft);
    setSaveFailed(false);
    setCopyStatus(null);
  };
  const reviewText = () => [
    labels.title,
    ...result.rows.map(row => [
      `${row.id} · ${labels.status[row.status]}`,
      row.previous === undefined || row.previous === row.next ? null : `${labels.labels.previous}: ${row.previous}`,
      row.next === undefined ? null : `${labels.labels.next}: ${row.next}`,
      row.note === undefined ? null : `${labels.labels.notes}: ${row.note}`,
    ].filter(Boolean).join('\n')),
  ].join('\n\n');

  return (
    <details className="min-w-0 rounded-lg border border-gray-200 bg-gray-50 dark:border-white/10 dark:bg-white/[0.025]">
      <summary className="min-h-10 cursor-pointer rounded-lg px-3 py-2.5 text-sm font-medium text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:text-gray-100 dark:hover:bg-white/5">
        {labels.title}
      </summary>
      <div className="space-y-3 border-t border-gray-200 p-3 md:p-4 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-gray-700 dark:text-gray-300">{labels.description}</p>
          <button type="button" onClick={toggleDemo} className={quietButton}>{demo ? labels.closeDemo : labels.demo}</button>
        </div>
        {demo && <p className="rounded-md bg-teal-50 p-2 text-sm text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">{labels.demoNotice}</p>}
        <p id={helpId} className="text-sm text-gray-700 dark:text-gray-300">{labels.format}</p>
        <div className="grid gap-3 md:grid-cols-2">
          {fields.map(field => (
            <label key={field} className={`min-w-0 space-y-1 text-sm text-gray-800 dark:text-gray-200 ${field === 'notes' ? 'md:col-span-2' : ''}`}>
              <span>{labels.labels[field]}</span>
              <textarea aria-describedby={helpId} className={fieldClass}
                rows={field === 'notes' ? 3 : 5} maxLength={MAX_REVIEW_INPUT}
                value={active[field]} onChange={event => update(field, event.target.value)} />
            </label>
          ))}
        </div>
        {!demo && saveFailed && (
          <div role="alert" className="space-y-2 rounded-md border border-amber-300 p-2 text-sm text-amber-900 dark:border-amber-700 dark:text-amber-200">
            <p>{labels.unsaved}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={quietButton} onClick={() => void exportReview(textOfDraft())}>{labels.copyDraft}</button>
              <button type="button" className={quietButton} onClick={reloadDraft}>{labels.reload}</button>
            </div>
          </div>
        )}
        {result.issues.length > 0 ? (
          <ul className="list-disc space-y-1 ps-5 text-sm text-amber-900 dark:text-amber-200" aria-live="polite">
            {result.issues.slice(0, 10).map((issue, index) => (
              <li key={index} className="break-words">
                {labels.labels[issue.source]}{issue.line > 0 ? ` · ${issue.line}` : ''}: {labels.issue[issue.kind](issue.id)}
              </li>
            ))}
            {result.issues.length > 10 && <li>+{result.issues.length - 10}</li>}
          </ul>
        ) : result.rows.length === 0 ? (
          <p className="text-sm text-gray-700 dark:text-gray-300">{labels.empty}</p>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-gray-700 dark:text-gray-300">{labels.guide}</p>
            {!active.next.trim() && <p className="text-sm text-amber-900 dark:text-amber-200">{labels.removedOnly}</p>}
            <ul className="divide-y divide-gray-200 rounded-md border border-gray-200 dark:divide-white/10 dark:border-white/10">
              {result.rows.map(row => (
                <li key={row.id} className="space-y-1 break-words px-3 py-2 text-sm text-gray-800 dark:text-gray-200">
                  <p className="font-medium"><code className="break-all">{row.id}</code> · {labels.status[row.status]}</p>
                  {row.previous !== undefined && row.previous !== row.next && <p><strong>{labels.labels.previous}:</strong> {row.previous}</p>}
                  {row.next !== undefined && <p><strong>{labels.labels.next}:</strong> {row.next}</p>}
                  {row.note !== undefined && <p><strong>{labels.labels.notes}:</strong> {row.note}</p>}
                </li>
              ))}
            </ul>
            <button type="button" className={quietButton} onClick={() => void exportReview(reviewText())}>{labels.copy}</button>
          </div>
        )}
        <div role="status" aria-live="polite" className="text-sm text-gray-700 dark:text-gray-300">
          {copyStatus === 'copied' ? labels.copied : copyStatus === 'failed' ? labels.copyFailed : null}
        </div>
      </div>
    </details>
  );
}
