import { describe, expect, it } from 'vitest';
import { compareRequirements, EMPTY_REVIEW, MAX_REVIEW_INPUT, parseReviewDraft } from '../lib/requirementsReview';

describe('compareRequirements', () => {
  it('compares by exact ID, keeping notes on unchanged and removed items', () => {
    const result = compareRequirements({
      previous: 'R1: Before 18:00\r\nR2: Keep slot\r\nR3: Notify',
      next: 'R2: Keep slot\nR1: Before 18:00 inclusive\nR4: Once a day',
      notes: 'R2: Recheck after reloading.\nR3: Confirm delivery.',
    });
    expect(result.issues).toEqual([]);
    expect(result.rows).toEqual([
      { id: 'R2', status: 'unchanged', previous: 'Keep slot', next: 'Keep slot', note: 'Recheck after reloading.' },
      { id: 'R1', status: 'changed', previous: 'Before 18:00', next: 'Before 18:00 inclusive', note: undefined },
      { id: 'R4', status: 'added', previous: undefined, next: 'Once a day', note: undefined },
      { id: 'R3', status: 'removed', previous: 'Notify', next: undefined, note: 'Confirm delivery.' },
    ]);
  });

  it('does not produce a partial result for duplicates, unmatched notes or lines without IDs', () => {
    expect(compareRequirements({ previous: 'R1: a\nR1: b', next: 'No ID\nR2: ok', notes: 'R3: pending' })).toEqual({
      rows: [],
      issues: [
        { source: 'previous', line: 2, kind: 'duplicate', id: 'R1' },
        { source: 'next', line: 1, kind: 'format' },
        { source: 'notes', line: 1, kind: 'unlinked', id: 'R3' },
      ],
    });
  });

  it('does not assume R01 is R1 or ignore a deleted criterion', () => {
    expect(compareRequirements({ previous: 'R01: same', next: 'R1: same', notes: '' }).rows.map(row => row.status))
      .toEqual(['added', 'removed']);
    expect(compareRequirements({ previous: 'R1: need', next: '', notes: '' }).rows[0]?.status).toBe('removed');
  });

  it('bounds stored and compared inputs and accepts only supported drafts', () => {
    expect(parseReviewDraft(null)).toEqual(EMPTY_REVIEW);
    expect(parseReviewDraft(JSON.stringify({ version: 1, ...EMPTY_REVIEW, notes: 'R1: local note' })).notes).toBe('R1: local note');
    expect(() => parseReviewDraft(JSON.stringify({ version: 2, ...EMPTY_REVIEW }))).toThrow();
    expect(() => parseReviewDraft(JSON.stringify({ version: 1, ...EMPTY_REVIEW, notes: 'x'.repeat(MAX_REVIEW_INPUT + 1) }))).toThrow();
    expect(compareRequirements({ ...EMPTY_REVIEW, previous: 'x'.repeat(MAX_REVIEW_INPUT + 1) }).issues[0]?.kind).toBe('limit');
  });
});
