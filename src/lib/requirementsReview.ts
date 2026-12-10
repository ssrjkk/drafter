export const MAX_REVIEW_INPUT = 12_000;

export type ReviewStatus = 'added' | 'changed' | 'removed' | 'unchanged';
export type ReviewSource = 'previous' | 'next' | 'notes';
export interface ReviewDraft { previous: string; next: string; notes: string }
export interface ReviewIssue { source: ReviewSource; line: number; kind: 'format' | 'duplicate' | 'unlinked' | 'limit'; id?: string }
export interface ReviewRow { id: string; status: ReviewStatus; previous?: string; next?: string; note?: string }
export type ReviewResult = { rows: ReviewRow[]; issues: ReviewIssue[] };

function parse(text: string, source: ReviewSource, issues: ReviewIssue[]) {
  const rows = new Map<string, { text: string; line: number }>();
  if (text.length > MAX_REVIEW_INPUT) {
    issues.push({ source, line: 0, kind: 'limit' });
    return rows;
  }
  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    if (!raw.trim()) return;
    const match = /^\s*(R[0-9]+)\s*:\s*(\S.*?)\s*$/.exec(raw);
    if (!match || match[1] === undefined || match[2] === undefined) {
      issues.push({ source, line, kind: 'format' });
      return;
    }
    const [, id, value] = match;
    if (rows.has(id)) {
      issues.push({ source, line, kind: 'duplicate', id });
      return;
    }
    rows.set(id, { text: value, line });
  });
  return rows;
}

export function compareRequirements(draft: ReviewDraft): ReviewResult {
  const issues: ReviewIssue[] = [];
  const previous = parse(draft.previous, 'previous', issues);
  const next = parse(draft.next, 'next', issues);
  const notes = parse(draft.notes, 'notes', issues);
  for (const [id, { line }] of notes) {
    if (!previous.has(id) && !next.has(id)) issues.push({ source: 'notes', line, kind: 'unlinked', id });
  }
  // Invalid inputs never produce partial output or a copyable, misleading report.
  if (issues.length) return { rows: [], issues };
  const rows: ReviewRow[] = [];
  for (const id of new Set([...next.keys(), ...previous.keys()])) {
    const before = previous.get(id)?.text;
    const after = next.get(id)?.text;
    const status = before === undefined ? 'added' : after === undefined ? 'removed' :
      before === after ? 'unchanged' : 'changed';
    rows.push({ id, status, previous: before, next: after, note: notes.get(id)?.text });
  }
  return { rows, issues };
}

export const EMPTY_REVIEW: ReviewDraft = { previous: '', next: '', notes: '' };

export function parseReviewDraft(raw: string | null): ReviewDraft {
  if (raw === null) return EMPTY_REVIEW;
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object' || !('version' in data) || data.version !== 1 ||
    !('previous' in data) || !('next' in data) || !('notes' in data) ||
    typeof data.previous !== 'string' || typeof data.next !== 'string' || typeof data.notes !== 'string' ||
    [data.previous, data.next, data.notes].some(value => value.length > MAX_REVIEW_INPUT)) {
    throw new Error('Unsupported review draft');
  }
  return { previous: data.previous, next: data.next, notes: data.notes };
}
