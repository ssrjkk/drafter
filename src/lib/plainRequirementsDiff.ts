import { MAX_REVIEW_INPUT } from './requirementsReview';

export const MAX_PLAIN_REVIEW_LINES = 400;
export interface PlainReviewDraft { previous: string; next: string }
export interface PlainDiffRow {
  kind: 'unchanged' | 'removed' | 'added';
  before?: number;
  after?: number;
  text: string;
}
export type PlainDiff = { status: 'limit' } | {
  status: 'ok';
  rows: PlainDiffRow[];
  added: number;
  removed: number;
};

export const EMPTY_PLAIN_REVIEW: PlainReviewDraft = { previous: '', next: '' };

function lines(text: string) {
  return text.replace(/\r\n?/g, '\n').split('\n')
    .map((text, index) => ({ text, line: index + 1 }))
    .filter(row => row.text.trim());
}

/** A bounded ordered line diff. It never guesses which changed lines mean the same requirement. */
export function diffPlainRequirements(draft: PlainReviewDraft): PlainDiff {
  if (draft.previous.length > MAX_REVIEW_INPUT || draft.next.length > MAX_REVIEW_INPUT) return { status: 'limit' };
  const previous = lines(draft.previous);
  const next = lines(draft.next);
  if (previous.length > MAX_PLAIN_REVIEW_LINES || next.length > MAX_PLAIN_REVIEW_LINES) return { status: 'limit' };

  // Map each distinct line once so the DP only compares integers, not long text.
  const lineIds = new Map<string, number>();
  const idOf = (text: string): number => {
    const existing = lineIds.get(text);
    if (existing !== undefined) return existing;
    const id = lineIds.size + 1;
    lineIds.set(text, id);
    return id;
  };
  const beforeIds = previous.map(row => idOf(row.text));
  const afterIds = next.map(row => idOf(row.text));
  const width = next.length + 1;
  const lcs = new Uint16Array((previous.length + 1) * width);
  const lengthAt = (i: number, j: number) => lcs[i * width + j] ?? 0;
  for (let i = previous.length - 1; i >= 0; i--) {
    for (let j = next.length - 1; j >= 0; j--) {
      lcs[i * width + j] = beforeIds[i] === afterIds[j]
        ? 1 + lengthAt(i + 1, j + 1) : Math.max(lengthAt(i + 1, j), lengthAt(i, j + 1));
    }
  }

  const rows: PlainDiffRow[] = [];
  let added = 0;
  let removed = 0;
  let i = 0;
  let j = 0;
  while (i < previous.length || j < next.length) {
    const before = previous[i];
    const after = next[j];
    if (before && after && beforeIds[i] === afterIds[j]) {
      rows.push({ kind: 'unchanged', before: before.line, after: after.line, text: before.text });
      i++;
      j++;
    } else if (before && (!after || lengthAt(i + 1, j) >= lengthAt(i, j + 1))) {
      rows.push({ kind: 'removed', before: before.line, text: before.text });
      removed++;
      i++;
    } else if (after) {
      rows.push({ kind: 'added', after: after.line, text: after.text });
      added++;
      j++;
    }
  }
  return { status: 'ok', rows, added, removed };
}

export function parsePlainReviewDraft(raw: string | null): PlainReviewDraft {
  if (raw === null) return EMPTY_PLAIN_REVIEW;
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 ||
    !('previous' in data) || !('next' in data) ||
    typeof data.previous !== 'string' || typeof data.next !== 'string' ||
    data.previous.length > MAX_REVIEW_INPUT || data.next.length > MAX_REVIEW_INPUT) {
    throw new Error('Unsupported text comparison draft');
  }
  return { previous: data.previous, next: data.next };
}
