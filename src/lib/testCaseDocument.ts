const MAX_OUTPUT = 250_000;
const MAX_CASES = 150;
const MAX_STEPS = 60;
const metadata = ['Priority', 'Type', 'Requirement', 'Preconditions', 'Test data'] as const;
type Field = (typeof metadata)[number];

export interface TestCaseEntry {
  id: string;
  title: string;
  fields: Partial<Record<Field, string>>;
  steps: string[];
  expected: string;
  raw: string;
}

export const testCaseOutputFormat = `Write plain Markdown, with no code fence, table, introduction, or conclusion.
Repeat this exact block for each case. Keep the heading prefix, ID format and field labels in English; localize all values to the language of the requirements. Omit metadata lines with no known value; never invent requirement IDs, preconditions or test data. For Requirement use a single bare existing ID such as R7, without a title. Put metadata before Steps. Each numbered step and the expected result must fit on one source line.

### TC-001: Descriptive title
Priority: P0
Type: Functional
Requirement: Existing requirement ID
Preconditions: Known starting state
Test data: Known input values
Steps:
1. First action
2. Next action
Expected result: Verifiable result

After the last case, write --- on a line by itself to mark the end of the document.`;

/** Strict by design: unrecognized or incomplete responses stay in the raw view. */
export function parseTestCaseDocument(output: string): TestCaseEntry[] | null {
  if (!output || output.length > MAX_OUTPUT) return null;
  const lines = output.replace(/\r\n/g, '\n').trim().split('\n');
  if (lines.pop()?.trim() !== '---') return null;
  const result: TestCaseEntry[] = [];
  const ids = new Set<string>();
  let i = 0;
  const row = (index: number) => lines[index]?.trim() ?? '';
  while (i < lines.length) {
    if (!row(i)) { i++; continue; }
    const start = i;
    const heading = /^### (TC-\d{3,6}): (\S.*)$/.exec(row(i++));
    const id = heading?.[1];
    const title = heading?.[2];
    if (!id || !title || ids.has(id) || result.length >= MAX_CASES) return null;
    ids.add(id);
    const fields: TestCaseEntry['fields'] = {};
    while (i < lines.length && row(i) !== 'Steps:') {
      const line = row(i++);
      if (!line) continue;
      const field = metadata.find(name => line.startsWith(`${name}: `));
      if (!field || fields[field] !== undefined) return null;
      const value = line.slice(field.length + 2).trim();
      if (!value || (field === 'Priority' && !/^P[0-3]$/.test(value))) return null;
      fields[field] = value;
    }
    if (row(i++) !== 'Steps:') return null;
    const steps: string[] = [];
    while (i < lines.length && !row(i).startsWith('Expected result:')) {
      const line = row(i++);
      if (!line) continue;
      const step = /^(\d+)\. (\S.*)$/.exec(line);
      if (!step?.[2] || Number(step[1]) !== steps.length + 1 || steps.length >= MAX_STEPS) return null;
      steps.push(step[2]);
    }
    const expected = /^Expected result: (\S.*)$/.exec(row(i++))?.[1];
    if (!expected || !steps.length) return null;
    result.push({ id, title, fields, steps, expected, raw: lines.slice(start, i).join('\n') });
  }
  return result.length ? result : null;
}
