import { describe, expect, it } from 'vitest';
import { parseTestCaseDocument } from '../lib/testCaseDocument';

const first = `### TC-001: Занятый интервал
Priority: P1
Requirement: R7
Steps:
1. Выбрать занятый интервал.
2. Подтвердить перенос.
Expected result: Прежний интервал сохранён.`;
const second = `### TC-002: Boundary | 18:00
Test data: 18:00
Steps:
1. Attempt to reschedule at 18:00.
Expected result: The endpoint refuses the request.`;

describe('parseTestCaseDocument', () => {
  it('preserves localized source and does not invent missing values', () => {
    expect(parseTestCaseDocument(`${first}\n\n${second}\n---\n`)).toEqual([
      {
        id: 'TC-001', title: 'Занятый интервал', fields: { Priority: 'P1', Requirement: 'R7' },
        steps: ['Выбрать занятый интервал.', 'Подтвердить перенос.'],
        expected: 'Прежний интервал сохранён.', raw: first,
      },
      {
        id: 'TC-002', title: 'Boundary | 18:00', fields: { 'Test data': '18:00' },
        steps: ['Attempt to reschedule at 18:00.'],
        expected: 'The endpoint refuses the request.', raw: second,
      },
    ]);
  });

  it('supports Windows line breaks', () => {
    expect(parseTestCaseDocument(`${first}\n---`.replace(/\n/g, '\r\n'))?.[0]?.id).toBe('TC-001');
  });

  it.each([
    'A legacy markdown response',
    first,
    `${first}\n---\nA qualification not represented by the list`,
    `Here are the cases.\n${first}\n---`,
    `${first}\n\n${first}\n---`,
    `${first.replace('Priority: P1', 'Priority: P5')}\n---`,
    `${first.replace('2. Подтвердить', '4. Подтвердить')}\n---`,
    `${first.replace('Steps:', 'Steps:\nDangerously incomplete action')}\n---`,
    `${first.replace('Requirement: R7', 'Requirement: R7\nRequirement: R8')}\n---`,
    `${first.replace(/Expected result:.*/, 'Expected result: ')}\n---`,
  ])('leaves unrecognized or incomplete content in its original view: %s', input => {
    expect(parseTestCaseDocument(input)).toBeNull();
  });
});
