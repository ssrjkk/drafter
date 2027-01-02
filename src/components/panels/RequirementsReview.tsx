import { useId, useMemo, useRef, useState } from 'react';
import { getLocale } from '../../lib/i18n';
import { copyToClipboard } from '../../lib/utils';
import { compareRequirements, EMPTY_REVIEW, MAX_REVIEW_INPUT, parseReviewDraft, type ReviewDraft, type ReviewSource } from '../../lib/requirementsReview';
import { reviewCopy } from './requirementsReviewCopy';
import { PlainRequirementsReview } from './PlainRequirementsReview';
import { plainReviewCopy } from './plainReviewCopy';
import { ReviewInspector } from './ReviewInspector';

const fields: ReviewSource[] = ['previous', 'next', 'notes'];
const quietButton = 'inline-flex min-h-10 items-center rounded-md border border-gray-300 px-3 py-1 text-sm text-gray-800 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50 dark:border-white/20 dark:text-gray-100 dark:hover:bg-white/10';
const fieldClass = 'workspace-field w-full resize-y';

function initialDraft(storageKey: string) {
  let raw: string | null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    return { draft: EMPTY_REVIEW, raw: null, failed: true, corrupt: false };
  }
  try {
    return { draft: parseReviewDraft(raw), raw, failed: false, corrupt: false };
  } catch {
    return { draft: EMPTY_REVIEW, raw, failed: true, corrupt: true };
  }
}

type ReviewMode = 'plain' | 'id';

export function RequirementsReview({ projectId }: { projectId?: number | null }) {
  const scope = projectId ?? 'standalone';
  return <ReviewWorkspace key={scope} scope={scope} />;
}

function ReviewWorkspace({ scope }: { scope: number | 'standalone' }) {
  const locale = getLocale();
  const labels = reviewCopy[locale];
  const modes = plainReviewCopy[locale];
  const title = useId();
  const idStorage = `drafter-review-v1:${scope}`;
  const plainStorage = `drafter-review-text-v1:${scope}`;
  const preference = `drafter-review-mode:${scope}`;
  const [mode, setMode] = useState<ReviewMode>(() => {
    try {
      const chosen = localStorage.getItem(preference);
      if (chosen === 'plain' || chosen === 'id') return chosen;
      if (localStorage.getItem(idStorage) !== null && localStorage.getItem(plainStorage) === null) return 'id';
    } catch { /* An unavailable preference must not block comparison. */ }
    return 'plain';
  });
  const choose = (value: ReviewMode) => {
    setMode(value);
    try { localStorage.setItem(preference, value); } catch { /* Mode still works for this visit. */ }
  };
  return (
    <section className="min-w-0 space-y-4" aria-labelledby={title}>
      <header className="workspace-document-head">
        <h2 id={title} className="workspace-document-title">{labels.title}</h2>
      </header>
      <div role="group" aria-label={modes.mode} className="review-mode">
        <button type="button" aria-pressed={mode === 'plain'} onClick={() => choose('plain')}>{modes.plain}</button>
        <button type="button" aria-pressed={mode === 'id'} onClick={() => choose('id')}>{modes.id}</button>
      </div>
      <div hidden={mode !== 'plain'}><PlainRequirementsReview storageKey={plainStorage} /></div>
      <div hidden={mode !== 'id'}><ReviewPanel storageKey={idStorage} /></div>
    </section>
  );
}

function ReviewPanel({ storageKey }: { storageKey: string }) {
  const locale = getLocale();
  const labels = reviewCopy[locale];
  const recoveryLabels = plainReviewCopy[locale];
  const helpId = useId();
  const [restored] = useState(() => initialDraft(storageKey));
  const [draft, setDraft] = useState(restored.draft);
  const [saveFailed, setSaveFailed] = useState(restored.failed);
  const [corruptRaw, setCorruptRaw] = useState(restored.corrupt ? restored.raw : null);
  // Ordinary writes may only replace a successfully parsed snapshot.
  const savedRaw = useRef(restored.failed ? null : restored.raw);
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
      if (corruptRaw !== null || localStorage.getItem(storageKey) !== savedRaw.current) throw new Error('Draft changed');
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
    if (saved.failed) {
      // A transient read failure must not clear known corruption.
      if (saved.corrupt) setCorruptRaw(saved.raw);
      setSaveFailed(true);
      return;
    }
    savedRaw.current = saved.raw;
    setDraft(saved.draft);
    setCorruptRaw(null);
    setSaveFailed(false);
    setCopyStatus(null);
  };
  const replaceCorrupt = () => {
    if (demo || corruptRaw === null || !window.confirm(recoveryLabels.replaceCorruptConfirm)) return;
    try {
      // Recheck the observed damaged bytes: another tab may have recovered them.
      if (localStorage.getItem(storageKey) !== corruptRaw) throw new Error('Draft changed');
      const encoded = JSON.stringify({ ...draft, version: 1 });
      localStorage.setItem(storageKey, encoded);
      savedRaw.current = encoded;
      setCorruptRaw(null);
      setSaveFailed(false);
      setCopyStatus(null);
    } catch {
      setSaveFailed(true);
    }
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-(--workspace-muted)">{labels.description}</p>
        <button type="button" onClick={toggleDemo} className={quietButton}>{demo ? labels.closeDemo : labels.demo}</button>
      </div>
      {demo && <p className="rounded-md bg-teal-50 p-2 text-sm text-teal-900 dark:bg-teal-950/40 dark:text-teal-100">{labels.demoNotice}</p>}
      <p id={helpId} className="text-sm text-gray-700 dark:text-gray-300">{labels.format}</p>
      <div className="review-sources">
        {fields.map(field => (
          <label key={field} className="min-w-0 space-y-1 text-sm text-(--workspace-ink)">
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
            {corruptRaw !== null && <>
              <button type="button" className={quietButton} onClick={() => void exportReview(corruptRaw)}>{recoveryLabels.copyCorrupt}</button>
              <button type="button" className={quietButton} onClick={replaceCorrupt}>{recoveryLabels.replaceCorrupt}</button>
            </>}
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
          <div className="review-packet review-packet--result">
            <ReviewInspector rows={result.rows} />
          </div>
          <button type="button" className={quietButton} onClick={() => void exportReview(reviewText())}>{labels.copy}</button>
        </div>
      )}
      <div role="status" aria-live="polite" className="text-sm text-gray-700 dark:text-gray-300">
        {copyStatus === 'copied' ? labels.copied : copyStatus === 'failed' ? labels.copyFailed : null}
      </div>
    </div>
  );
}
