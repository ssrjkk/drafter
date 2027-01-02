import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { getLocale } from '../../lib/i18n';
import { MAX_REVIEW_INPUT } from '../../lib/requirementsReview';
import { diffPlainRequirements, EMPTY_PLAIN_REVIEW, parsePlainReviewDraft, type PlainReviewDraft } from '../../lib/plainRequirementsDiff';
import { copyToClipboard } from '../../lib/utils';
import { reviewCopy } from './requirementsReviewCopy';
import { plainReviewCopy } from './plainReviewCopy';

const sources = ['previous', 'next'] as const;
const markers = { added: '+', removed: '−', unchanged: '·' };

function readDraft(key: string) {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { raw: null, value: EMPTY_PLAIN_REVIEW, failed: true, corrupt: false };
  }
  try {
    return { raw, value: parsePlainReviewDraft(raw), failed: false, corrupt: false };
  } catch {
    return { raw, value: EMPTY_PLAIN_REVIEW, failed: true, corrupt: true };
  }
}

export function PlainRequirementsReview({ storageKey }: { storageKey: string }) {
  const locale = getLocale();
  const labels = plainReviewCopy[locale];
  const common = reviewCopy[locale];
  const helpId = useId();
  const resultId = useId();
  const [initial] = useState(() => readDraft(storageKey));
  const [draft, setDraft] = useState(initial.value);
  const [saveFailed, setSaveFailed] = useState(initial.failed);
  const [corruptRaw, setCorruptRaw] = useState(initial.corrupt ? initial.raw : null);
  const [pasteRejected, setPasteRejected] = useState(false);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed' | null>(null);
  // Only a parsed, valid snapshot may authorize ordinary writes.
  const savedRaw = useRef(initial.failed ? null : initial.raw);
  const hasUnsavedEdits = useRef(false);
  const copyVersion = useRef(0);
  const result = useMemo(() => diffPlainRequirements(draft), [draft]);

  useEffect(() => {
    const syncSavedDraft = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage ||
          (event.key !== storageKey && event.key !== null) || hasUnsavedEdits.current) return;
      // Read the latest value rather than replaying possibly queued storage events.
      const restored = readDraft(storageKey);
      if (restored.failed) {
        // A transient read failure does not invalidate previously observed corruption.
        if (restored.corrupt) setCorruptRaw(restored.raw);
        setSaveFailed(true);
        return;
      }
      if (restored.raw !== savedRaw.current) {
        savedRaw.current = restored.raw;
        copyVersion.current++;
        setCopyStatus(null);
        setPasteRejected(false);
        setDraft(restored.value);
      }
      setCorruptRaw(null);
      setSaveFailed(false);
    };
    window.addEventListener('storage', syncSavedDraft);
    return () => window.removeEventListener('storage', syncSavedDraft);
  }, [storageKey]);

  const clearCopy = () => {
    copyVersion.current++;
    setCopyStatus(null);
  };
  const copy = async (text: string) => {
    clearCopy();
    const version = copyVersion.current;
    const copied = await copyToClipboard(text);
    if (version === copyVersion.current) setCopyStatus(copied ? 'copied' : 'failed');
  };
  const update = (key: keyof PlainReviewDraft, text: string) => {
    clearCopy();
    setPasteRejected(false);
    const next = { ...draft, [key]: text };
    setDraft(next);
    hasUnsavedEdits.current = true;
    try {
      if (corruptRaw !== null || localStorage.getItem(storageKey) !== savedRaw.current) throw new Error('Draft changed');
      const raw = JSON.stringify({ ...next, version: 1 });
      localStorage.setItem(storageKey, raw);
      savedRaw.current = raw;
      hasUnsavedEdits.current = false;
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };
  const reload = () => {
    const restored = readDraft(storageKey);
    if (restored.failed) {
      // Likewise, do not forget the damaged value if this reload could not read it.
      if (restored.corrupt) setCorruptRaw(restored.raw);
      setSaveFailed(true);
      return;
    }
    clearCopy();
    savedRaw.current = restored.raw;
    hasUnsavedEdits.current = false;
    setDraft(restored.value);
    setCorruptRaw(null);
    setSaveFailed(false);
  };
  const replaceCorrupt = () => {
    if (corruptRaw === null || !window.confirm(labels.replaceCorruptConfirm)) return;
    try {
      // Do not discard a newer draft from another tab, even after confirmation.
      if (localStorage.getItem(storageKey) !== corruptRaw) throw new Error('Draft changed');
      const raw = JSON.stringify({ ...draft, version: 1 });
      localStorage.setItem(storageKey, raw);
      savedRaw.current = raw;
      hasUnsavedEdits.current = false;
      setCorruptRaw(null);
      setSaveFailed(false);
      clearCopy();
    } catch {
      setSaveFailed(true);
    }
  };
  const changed = result.status === 'ok' ? result.rows.filter(row => row.kind !== 'unchanged') : [];
  const visible = result.status === 'ok' && showUnchanged ? result.rows : changed;

  return (
    <div className="space-y-3">
      <p id={helpId} className="text-sm text-(--workspace-muted)">{labels.description}</p>
      <div className="review-sources review-sources--plain">
        {sources.map(source => <label key={source} className="min-w-0 space-y-1 text-sm text-(--workspace-ink)">
          <span>{common.labels[source]}</span>
          <textarea aria-describedby={helpId} className="workspace-field plain-review-input" rows={5} maxLength={MAX_REVIEW_INPUT}
            onPaste={event => {
              const input = event.currentTarget;
              const pasted = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
              if (input.value.length - (input.selectionEnd - input.selectionStart) + pasted.length > MAX_REVIEW_INPUT) {
                event.preventDefault();
                setPasteRejected(true);
              } else {
                setPasteRejected(false);
              }
            }}
            value={draft[source]} onChange={event => update(source, event.target.value)} />
        </label>)}
      </div>
      {pasteRejected && <p role="alert" className="workspace-stale">{labels.pasteLimit}</p>}
      {saveFailed && (
        <div role="alert" className="workspace-stale space-y-2">
          <p>{common.unsaved}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="workspace-quiet-button" onClick={() => void copy(sources.map(source => `${common.labels[source]}\n${draft[source]}`).join('\n\n'))}>{common.copyDraft}</button>
            <button type="button" className="workspace-quiet-button" onClick={reload}>{common.reload}</button>
            {corruptRaw !== null && <>
              <button type="button" className="workspace-quiet-button" onClick={() => void copy(corruptRaw)}>{labels.copyCorrupt}</button>
              <button type="button" className="workspace-quiet-button" onClick={replaceCorrupt}>{labels.replaceCorrupt}</button>
            </>}
          </div>
        </div>
      )}
      {result.status === 'limit' ? <p role="status">{labels.limit}</p> : !result.rows.length ? (
        <p className="text-sm text-(--workspace-muted)">{labels.empty}</p>
      ) : (
        <section aria-labelledby={resultId} className="plain-review-result space-y-3">
          <h3 id={resultId} className="workspace-pane-title">{labels.result}</h3>
          <p role="status" className="text-sm text-(--workspace-muted)">
            {changed.length ? `${labels.added}: ${result.added} · ${labels.removed}: ${result.removed}` : labels.same}
          </p>
          {(!draft.previous.trim() || !draft.next.trim()) && (
            <p className="text-sm text-(--workspace-muted)">{!draft.previous.trim() ? labels.oldEmpty : labels.newEmpty}</p>
          )}
          <p className="text-sm text-(--workspace-muted)">{labels.note}</p>
          <div className="flex flex-wrap gap-2">
            {result.rows.length > changed.length && <button type="button" className="workspace-quiet-button" onClick={() => setShowUnchanged(value => !value)}>
              {showUnchanged ? labels.hide : labels.show}
            </button>}
            {changed.length > 0 && <button type="button" className="workspace-quiet-button" onClick={() => void copy([
              labels.result,
              `${labels.added}: ${result.added} · ${labels.removed}: ${result.removed}`,
              ...changed.map(row => `${markers[row.kind]}${row.before ?? row.after} ${row.text}`),
            ].join('\n'))}>{labels.copy}</button>}
          </div>
          {visible.length > 0 && <div>
            <div className="plain-diff-legend" aria-hidden="true">
              <span className="plain-diff-index"><span>{labels.before}</span><span>{labels.after}</span></span>
              <span className="plain-diff-text">{labels.line}</span>
            </div>
            <ul className="plain-diff-list">
            {visible.map(row => <li key={`${row.kind}:${row.before ?? ''}:${row.after ?? ''}`} data-kind={row.kind}>
              <span className="sr-only">
                {labels[row.kind]}{row.before !== undefined ? ` · ${common.labels.previous}: ${row.before}` : ''}
                {row.after !== undefined ? ` · ${common.labels.next}: ${row.after}` : ''}
              </span>
              <span className="plain-diff-index" aria-hidden="true">
                <span>{row.before ?? ''}</span><span>{row.after ?? ''}</span><b>{markers[row.kind]}</b>
              </span>
              <span className="plain-diff-text">{row.text}</span>
            </li>)}
            </ul>
          </div>}
        </section>
      )}
      <div role="status" className="text-sm text-(--workspace-muted)">
        {copyStatus === 'copied' ? common.copied : copyStatus === 'failed' ? common.copyFailed : null}
      </div>
    </div>
  );
}
