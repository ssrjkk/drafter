const fields = ['Title', 'Actual', 'Expected', 'Steps', 'Environment', 'Evidence', 'Open questions'] as const;
type Field = (typeof fields)[number];

export interface BugReportDocument {
  title: string;
  actual: string | null;
  expected: string | null;
  steps: string[];
  environment: string | null;
  evidence: string | null;
  questions: string[];
}

export const bugReportOutputFormat = `Return only the following Markdown headings, in this order, and finish with --- on its own line. Keep heading names in English; use the input language for values. Do not add a code fence, a preamble or a conclusion. Place — on a line by itself in any section without information. Title is always one line describing the reported issue, not a diagnosis.

### Title
Concise symptom
### Actual
What was observed according to the input
### Expected
The expected behavior only if supported by the input
### Steps
1. An action documented in the input
2. The next documented action
### Environment
Only version, device, browser, or conditions provided in the input
### Evidence
Only provided logs, errors, or references to evidence
### Open questions
- A concrete question to resolve a material gap
---`;

function readList(value: string | null, ordered: boolean): string[] | null {
  if (value === null) return [];
  const output: string[] = [];
  for (const line of value.split('\n')) {
    if (!line.trim()) continue;
    if (output.length >= 50) return null;
    const text = line.trim();
    const prefix = ordered ? `${output.length + 1}. ` : '- ';
    if (!text.startsWith(prefix)) return null;
    const entry = text.slice(prefix.length).trim();
    if (!entry) return null;
    output.push(entry);
  }
  return output.length > 0 ? output : null;
}

/** Return null rather than dropping unrecognized, duplicate, or unfinished sections. */
export function parseBugReportDocument(output: string): BugReportDocument | null {
  if (!output || output.length > 100_000) return null;
  const lines = output.replace(/\r\n?/g, '\n').trim().split('\n');
  if (lines.pop()?.trim() !== '---') return null;
  const values = new Map<Field, string | null>();
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    const heading = lines.shift()?.trim();
    if (!field || heading !== `### ${field}`) return null;
    let end = 0;
    while (end < lines.length && !lines[end]?.trimStart().startsWith('#')) end++;
    const value = lines.splice(0, end).join('\n').trim();
    if (!value) return null;
    values.set(field, value === '—' ? null : value);
  }
  if (lines.length) return null;
  const title = values.get('Title');
  if (!title || title.includes('\n')) return null;
  const steps = readList(values.get('Steps') ?? null, true);
  const questions = readList(values.get('Open questions') ?? null, false);
  if (!steps || !questions) return null;
  return {
    title, steps, questions,
    actual: values.get('Actual') ?? null,
    expected: values.get('Expected') ?? null,
    environment: values.get('Environment') ?? null,
    evidence: values.get('Evidence') ?? null,
  };
}
