/**
 * Export panel with Markdown/PDF/JSON options
 * @module ExportPanel
 * @author ssrjkk
 */

import { memo, useState, useRef, useEffect } from 'react';
import { GlassCard, RippleButton } from '../ui';
import { copyToClipboard } from '../../lib';
import { ErrorService } from '../../lib/errorService';
import { ErrorCode, LIMITS } from '../../lib/constants';
import { getLocale, t } from '../../lib/i18n';

interface ExportPanelProps {
  output: string;
  context?: string;
  taskType?: string;
  projectName?: string;
  onClose?: () => void;
}

type ExportFormat = 'markdown' | 'pdf' | 'json';

const notices = {
  en: { context: 'Include original input', failed: 'Could not export. Try another format.', pdf: 'PDF cannot display every character. Use Markdown or JSON instead.', copy: 'Could not copy. Try exporting instead.' },
  ru: { context: 'Включить исходный текст', failed: 'Не удалось экспортировать. Попробуй другой формат.', pdf: 'PDF не отображает некоторые символы. Используй Markdown или JSON.', copy: 'Не удалось скопировать. Попробуй экспортировать.' },
  uk: { context: 'Додати вихідний текст', failed: 'Не вдалося експортувати. Спробуй інший формат.', pdf: 'PDF не відображає деякі символи. Використай Markdown або JSON.', copy: 'Не вдалося скопіювати. Спробуй експортувати.' },
};

export const ExportPanel = memo(function ExportPanel({ output, context, taskType, projectName, onClose }: ExportPanelProps) {
  const labels = notices[getLocale()];
  const [error, setError] = useState('');
  const [includeContext, setIncludeContext] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    };
  }, []);

  const handleExport = async (format: ExportFormat) => {
    setExporting(true);
    setError('');
    try {
      const { exportUtils } = await import('../../lib/export');
      const options = { output, context: includeContext ? context : undefined, taskType, projectName };
      
      const handlers: Record<ExportFormat, () => Promise<{ blob: Blob; filename: string }>> = {
        markdown: async () => ({
          blob: await exportUtils.toMarkdown(options),
          filename: exportUtils.generateFilename('md', taskType),
        }),
        pdf: async () => ({
          blob: await exportUtils.toPdf(options),
          filename: exportUtils.generateFilename('pdf', taskType),
        }),
        json: async () => ({
          blob: await exportUtils.toJson(options),
          filename: exportUtils.generateFilename('json', taskType),
        }),
      };

      const { blob, filename } = await handlers[format]();
      await exportUtils.downloadFile(blob, filename);
    } catch (err) {
      setError(err instanceof Error && err.message === 'PDF_UNSUPPORTED_CHARACTERS' ? labels.pdf : labels.failed);
      ErrorService.reportAsync(ErrorCode.EXPORT, err);
    } finally {
      setExporting(false);
    }
  };

  const handleCopy = async () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
    setCopied(false);
    setError('');
    if (!await copyToClipboard(output)) {
      setError(labels.copy);
      return;
    }
    setCopied(true);
    copiedTimerRef.current = setTimeout(() => setCopied(false), LIMITS.toastDurationMs);
  };

  const formats = [
    { id: 'markdown' as const, label: t('export.markdown'), icon: '📝', desc: t('export.descDocs') },
    { id: 'pdf' as const, label: t('export.pdf'), icon: '📄', desc: t('export.descPrintable') },
    { id: 'json' as const, label: t('export.json'), icon: '📋', desc: t('export.descRaw') }
  ] as const;

  return (
    <div className="overflow-hidden animate-fadeIn">
      <GlassCard className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300">{t('export.options')}</h4>
          {onClose && (
            <button
              onClick={onClose}
              className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
            >
              {t('common.close')}
            </button>
          )}
        </div>

        {context && (
          <label className="mb-3 flex items-center gap-2 text-xs">
            <input type="checkbox" checked={includeContext} onChange={event => setIncludeContext(event.target.checked)} />
            {labels.context}
          </label>
        )}
        {error && <p className="mb-3 text-xs text-red-700 dark:text-red-300" role="alert">{error}</p>}
        <div className="grid grid-cols-3 gap-3 mb-4">
          {formats.map(format => (
            <button
              key={format.id}
              onClick={() => handleExport(format.id)}
              disabled={exporting}
              className="flex flex-col items-center gap-2 p-3 bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 rounded-xl transition-all disabled:opacity-50"
            >
              <span className="text-2xl">{format.icon}</span>
              <span className="text-xs font-medium text-gray-800 dark:text-white">{format.label}</span>
              <span className="text-[10px] text-gray-500">{format.desc}</span>
            </button>
          ))}
        </div>

        <RippleButton
          onClick={handleCopy}
          variant="secondary"
          className="w-full !py-2 text-sm"
        >
          {copied ? `✅ ${t('export.copied')}` : `📋 ${t('export.copyToClipboard')}`}
        </RippleButton>
      </GlassCard>
    </div>
  );
});
