import { describe, expect, it } from 'vitest';
import { parseBugReportDocument } from '../lib/bugReportDocument';

const draft = `### Title
Форма сбрасывает время
### Actual
Система показала «Интервал занят», затем поле очистилось.
### Expected
—
### Steps
1. Выбрать занятый интервал.
2. Нажать «Подтвердить».
### Environment
—
### Evidence
Интервал занят
### Open questions
- Какое время должно отображаться после ошибки?
---`;

describe('parseBugReportDocument', () => {
  it('keeps observations and supplied evidence without inventing missing fields', () => {
    expect(parseBugReportDocument(draft.replace(/\n/g, '\r\n'))).toEqual({
      title: 'Форма сбрасывает время',
      actual: 'Система показала «Интервал занят», затем поле очистилось.',
      expected: null,
      steps: ['Выбрать занятый интервал.', 'Нажать «Подтвердить».'],
      environment: null,
      evidence: 'Интервал занят',
      questions: ['Какое время должно отображаться после ошибки?'],
    });
  });

  it('keeps explicitly unknown lists empty', () => {
    const report = parseBugReportDocument(draft
      .replace('1. Выбрать занятый интервал.\n2. Нажать «Подтвердить».', '—')
      .replace('- Какое время должно отображаться после ошибки?', '—'));
    expect(report?.steps).toEqual([]);
    expect(report?.questions).toEqual([]);
  });

  it.each([
    'Only plain text',
    draft.replace(/---$/, ''),
    draft.replace('### Expected\n—\n', ''),
    draft.replace('### Expected\n—', '### Expected\n### Actual\nAnother observation.'),
    draft.replace('2. Нажать', '4. Нажать'),
    draft.replace('- Какое время', 'Какое время'),
    draft.replace('### Evidence\nИнтервал занят', '### Evidence\n'),
    `${draft}\nUnclassified information`,
  ])('falls back instead of dropping malformed or partial material', input => {
    expect(parseBugReportDocument(input)).toBeNull();
  });
});
