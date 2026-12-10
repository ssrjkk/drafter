import { useId, useState, type ReactNode } from 'react';
import { getLocale } from '../../lib/i18n';
import { copyToClipboard } from '../../lib/utils';
import type { BugReportDocument } from '../../lib/bugReportDocument';

const copy = {
  en: { raw: 'Original response', report: 'Back to report', actual: 'Actual behavior', expected: 'Expected behavior',
    steps: 'Steps to reproduce', environment: 'Environment', evidence: 'Evidence',
    questions: 'What to clarify', missing: 'Not provided', noQuestions: 'No follow-up questions in the draft.', copyForTracker: 'Copy for issue tracker', copied: 'Copied', copyFailed: 'Could not copy' },
  ru: { raw: 'Исходный ответ', report: 'К баг-репорту', actual: 'Фактическое поведение', expected: 'Ожидаемое поведение',
    steps: 'Шаги воспроизведения', environment: 'Окружение', evidence: 'Логи и материалы',
    questions: 'Что уточнить', missing: 'Не указано', noQuestions: 'В черновике нет уточняющих вопросов.', copyForTracker: 'Скопировать для трекера', copied: 'Скопировано', copyFailed: 'Не удалось скопировать' },
  uk: { raw: 'Початкова відповідь', report: 'До баг-репорту', actual: 'Фактична поведінка', expected: 'Очікувана поведінка',
    steps: 'Кроки відтворення', environment: 'Середовище', evidence: 'Докази',
    questions: 'Що уточнити', missing: 'Не вказано', noQuestions: 'У чернетці немає уточнювальних запитань.', copyForTracker: 'Скопіювати для трекера', copied: 'Скопійовано', copyFailed: 'Не вдалося скопіювати' },
};

export function BugReportResult({ report, raw }: { report: BugReportDocument; raw: ReactNode }) {
  const labels = copy[getLocale()];
  const [showRaw, setShowRaw] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const titleId = useId();
  const text = (value: string | null) => value
    ? <p className="whitespace-pre-wrap">{value}</p>
    : <p className="text-(--workspace-muted)">{labels.missing}</p>;

  const copyDraft = async () => {
    setCopyStatus('');
    const sections = [
      [labels.actual, report.actual ?? labels.missing],
      [labels.expected, report.expected ?? labels.missing],
      [labels.steps, report.steps.map((step, index) => `${index + 1}. ${step}`).join('\n') || labels.missing],
      [labels.environment, report.environment ?? labels.missing],
      [labels.evidence, report.evidence ?? labels.missing],
      [labels.questions, report.questions.map(question => `- ${question}`).join('\n') || labels.noQuestions],
    ];
    const contents = [`# ${report.title}`, ...sections.map(([label, value]) => `## ${label}
${value}`)];
    setCopyStatus(await copyToClipboard(contents.join('\n\n')) ? labels.copied : labels.copyFailed);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="workspace-quiet-button" onClick={() => setShowRaw(prev => !prev)}>
          {showRaw ? labels.report : labels.raw}
        </button>
        {!showRaw && <button type="button" className="workspace-quiet-button" onClick={() => void copyDraft()}>{labels.copyForTracker}</button>}
        <span className="text-sm text-(--workspace-muted)" role="status">{copyStatus}</span>
      </div>
      {showRaw ? raw : (
        <article className="bug-report wrap-anywhere" aria-labelledby={titleId}>
          <h4 id={titleId}>{report.title}</h4>
          <dl>
            <div className="bug-observation">
              <dt>{labels.actual}</dt>
              <dd>{text(report.actual)}</dd>
            </div>
            <div className="bug-observation">
              <dt>{labels.expected}</dt>
              <dd>{text(report.expected)}</dd>
            </div>
            <div className="bug-wide">
              <dt>{labels.steps}</dt>
              <dd>{report.steps.length ? <ol className="list-decimal ps-5">
                {report.steps.map((step, index) => <li key={index}>{step}</li>)}
              </ol> : text(null)}</dd>
            </div>
            <div>
              <dt>{labels.environment}</dt>
              <dd>{text(report.environment)}</dd>
            </div>
            <div>
              <dt>{labels.evidence}</dt>
              <dd>{report.evidence
                ? <pre className="whitespace-pre-wrap wrap-anywhere font-mono text-sm">{report.evidence}</pre>
                : text(null)}</dd>
            </div>
            <div className="bug-wide">
              <dt>{labels.questions}</dt>
              <dd>{report.questions.length ? <ul className="list-disc ps-5">
                {report.questions.map((question, index) => <li key={index}>{question}</li>)}
              </ul> : <p className="text-(--workspace-muted)">{labels.noQuestions}</p>}</dd>
            </div>
          </dl>
        </article>
      )}
    </div>
  );
}
