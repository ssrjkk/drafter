import { describe, expect, it } from 'vitest';
import { diffPlainRequirements, MAX_PLAIN_REVIEW_LINES, parsePlainReviewDraft } from '../lib/plainRequirementsDiff';

describe('diffPlainRequirements', () => {
  it('reports exact textual changes without inventing requirement relationships', () => {
    const previous = 'Прежний адрес сохраняется.\r\n\r\nПеренос доступен до 18:00.\r\nУведомления включены.';
    const next = 'Прежний адрес сохраняется.\nПеренос доступен до 19:00.\nУведомления включены.';
    expect(diffPlainRequirements({ previous, next })).toEqual({
      status: 'ok', removed: 1, added: 1,
      rows: [
        { kind: 'unchanged', before: 1, after: 1, text: 'Прежний адрес сохраняется.' },
        { kind: 'removed', before: 3, text: 'Перенос доступен до 18:00.' },
        { kind: 'added', after: 2, text: 'Перенос доступен до 19:00.' },
        { kind: 'unchanged', before: 4, after: 3, text: 'Уведомления включены.' },
      ],
    });
  });

  it('preserves duplicates and both ordered inputs', () => {
    const result = diffPlainRequirements({ previous: 'A\nA\nB\nC', next: 'A\nC\nA\nB\nD' });
    if (result.status !== 'ok') throw Error('unexpected limit');
    expect(result.rows.filter(row => row.before !== undefined).map(row => row.text)).toEqual(['A', 'A', 'B', 'C']);
    expect(result.rows.filter(row => row.after !== undefined).map(row => row.text)).toEqual(['A', 'C', 'A', 'B', 'D']);
    expect(result.added).toBe(2);
    expect(result.removed).toBe(1);
  });

  it('keeps whitespace differences in non-empty lines and permits one empty version', () => {
    expect(diffPlainRequirements({ previous: '  A', next: 'A' })).toMatchObject({ added: 1, removed: 1 });
    expect(diffPlainRequirements({ previous: '\n  \n', next: 'New' })).toMatchObject({ added: 1, removed: 0 });
    expect(diffPlainRequirements({ previous: 'Old', next: '' })).toMatchObject({ added: 0, removed: 1 });
  });

  it('stops at the explicit size limits rather than returning a partial diff', () => {
    expect(diffPlainRequirements({ previous: 'A\n'.repeat(MAX_PLAIN_REVIEW_LINES + 1), next: 'B' })).toEqual({ status: 'limit' });
    expect(diffPlainRequirements({ previous: '', next: 'A'.repeat(12_001) })).toEqual({ status: 'limit' });
  });

  it('restores only the supported draft shape', () => {
    expect(parsePlainReviewDraft('{"version":1,"previous":"A","next":"B"}')).toEqual({ previous: 'A', next: 'B' });
    expect(() => parsePlainReviewDraft('{"version":2,"previous":"A","next":"B"}')).toThrow();
  });
});
