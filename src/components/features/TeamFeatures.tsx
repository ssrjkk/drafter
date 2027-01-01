/** Import and export a versioned, portable project file. */
import { memo, useState } from 'react';
import { GlassCard, Accordion, useToast } from '../ui';
import { copyToClipboard } from '../../lib';
import { getLocale } from '../../lib/i18n';
import { parseProjectBackup, ProjectBackupError, MAX_BACKUP_BYTES, type BackupErrorCode } from '../../lib/projectBackup';
import type { Project } from '../../types';

interface TeamFeaturesProps {
  currentProject: Project | null;
  onExportForTeam: (project: Project) => Promise<string>;
  onImportFromTeam: (data: string) => Promise<boolean>;
}

const strings = {
  en: {
    title: 'Project backup', subtitle: 'Portable JSON file',
    description: 'Includes saved project notes, memory, and task history. Excludes API settings, drafts, and attachments. Review the file before sharing.',
    export: 'Prepare backup', select: 'Select a project to make a backup.',
    download: 'Download JSON', copy: 'Copy JSON', copied: 'Backup copied.', failedCopy: 'Could not copy. Download the JSON instead.',
    openFile: 'Open JSON file', paste: 'Or paste a project backup', preview: 'Backup contents',
    restore: 'Restore as a new project', saved: 'Restored as a new project.',
    storage: 'Could not save the project. Your existing projects were not changed.',
    read: 'Could not read this file. Choose it again or paste its text.',
    counts: (tasks: number, items: number) => `History: ${tasks} · Memory: ${items}`,
    prepareFailed: 'Could not prepare the backup. Check that project notes are saved and try again.',
    errors: { format: 'This is not a Drafter project backup.', version: 'This backup version is not supported.',
      size: 'The project backup exceeds 32 MB.', project: 'The file contains invalid project details.',
      memory: 'The file contains invalid memory records.', history: 'The file contains invalid history records.' },
  },
  ru: {
    title: 'Копия проекта', subtitle: 'Файл JSON для переноса',
    description: 'Включает сохранённые заметки, память и историю задач. Не включает настройки API, черновики и вложения. Проверь содержимое перед отправкой.',
    export: 'Подготовить копию', select: 'Выбери проект, чтобы сделать копию.',
    download: 'Скачать JSON', copy: 'Копировать JSON', copied: 'Копия в буфере.', failedCopy: 'Не удалось скопировать. Скачай JSON.',
    openFile: 'Открыть файл JSON', paste: 'Или вставь содержимое копии', preview: 'Содержимое копии',
    restore: 'Восстановить как новый проект', saved: 'Восстановлено как новый проект.',
    storage: 'Не удалось сохранить проект. Существующие проекты не изменились.',
    read: 'Файл не прочитан. Выбери его снова или вставь текст.',
    counts: (tasks: number, items: number) => `История: ${tasks} · Память: ${items}`,
    prepareFailed: 'Не удалось подготовить копию. Проверьте сохранение заметок проекта и попробуйте ещё раз.',
    errors: { format: 'Это не копия проекта Drafter.', version: 'Эта версия копии не поддерживается.',
      size: 'Копия проекта больше 32 МБ.', project: 'В файле неверные сведения о проекте.',
      memory: 'В файле неверные записи памяти.', history: 'В файле неверные записи истории.' },
  },
  uk: {
    title: 'Копія проєкту', subtitle: 'Файл JSON для перенесення',
    description: 'Містить збережені нотатки, пам’ять та історію завдань. Без налаштувань API, чернеток і вкладень. Перевір вміст перед поширенням.',
    export: 'Підготувати копію', select: 'Вибери проєкт, щоб зробити копію.',
    download: 'Завантажити JSON', copy: 'Копіювати JSON', copied: 'Копію додано до буфера.', failedCopy: 'Не вдалося скопіювати. Завантаж JSON.',
    openFile: 'Відкрити файл JSON', paste: 'Або встав вміст копії', preview: 'Вміст копії',
    restore: 'Відновити як новий проєкт', saved: 'Відновлено як новий проєкт.',
    storage: 'Не вдалося зберегти проєкт. Наявні проєкти не змінено.',
    read: 'Файл не прочитано. Вибери його знову або встав текст.',
    counts: (tasks: number, items: number) => `Історія: ${tasks} · Пам’ять: ${items}`,
    prepareFailed: 'Не вдалося підготувати копію. Перевірте збереження нотаток проєкту й спробуйте ще раз.',
    errors: { format: 'Це не копія проєкту Drafter.', version: 'Ця версія копії не підтримується.',
      size: 'Копія проєкту більша за 32 МБ.', project: 'У файлі некоректні дані про проєкт.',
      memory: 'У файлі некоректні записи пам’яті.', history: 'У файлі некоректні записи історії.' },
  },
};

export const TeamFeatures = memo(function TeamFeatures({ currentProject, onExportForTeam, onImportFromTeam }: TeamFeaturesProps) {
  const labels = strings[getLocale()];
  const [exportData, setExportData] = useState('');
  const [importData, setImportData] = useState('');
  const [pasteData, setPasteData] = useState('');
  const [preview, setPreview] = useState<{ name: string; tasks: number; entries: number } | null>(null);
  const [error, setError] = useState<BackupErrorCode | 'storage' | 'read' | 'prepareFailed'>();
  const [busy, setBusy] = useState(false);
  const { addToast } = useToast();

  function inspect(data: string) {
    setImportData(data);
    setPreview(null);
    setError(undefined);
    if (!data.trim()) return;
    try {
      const parsed = parseProjectBackup(data);
      setPreview({ name: parsed.project.name, tasks: parsed.tasks.length, entries: parsed.entries.length });
    } catch (cause) {
      setError(cause instanceof ProjectBackupError ? cause.code : 'format');
    }
  }

  async function openFile(file: File) {
    setBusy(true);
    setPreview(null);
    setImportData('');
    setPasteData('');
    setError(undefined);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new ProjectBackupError('size');
      inspect(await file.text());
    } catch (cause) {
      setError(cause instanceof ProjectBackupError ? cause.code : 'read');
    } finally { setBusy(false); }
  }

  async function prepare() {
    if (!currentProject) return;
    setBusy(true);
    setExportData('');
    setError(undefined);
    try {
      setExportData(await onExportForTeam(currentProject));
    } catch (cause) {
      setError(cause instanceof ProjectBackupError ? cause.code : 'prepareFailed');
    } finally { setBusy(false); }
  }

  async function download() {
    try {
      const { exportUtils } = await import('../../lib/export');
      const name = currentProject?.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 80) || 'drafter';
      await exportUtils.downloadFile(new Blob([exportData], { type: 'application/json;charset=utf-8' }), name + '-backup.json');
    } catch { setError('read'); }
  }

  async function restore() {
    if (!preview || !importData) return;
    setBusy(true);
    setError(undefined);
    try {
      if (!await onImportFromTeam(importData)) throw new Error('Unable to persist imported project.');
      inspect('');
      setPasteData('');
      addToast(labels.saved, 'success');
    } catch (cause) {
      setError(cause instanceof ProjectBackupError ? cause.code : 'storage');
    } finally { setBusy(false); }
  }

  return (
    <Accordion title={labels.title} subtitle={labels.subtitle}>
      <GlassCard className="space-y-4 p-4 text-xs">
        <p className="text-gray-600 dark:text-gray-400">{labels.description}</p>
        {!currentProject ? <p>{labels.select}</p> : (
          <div className="space-y-2">
            <button type="button" className="px-2 py-2 font-semibold text-teal-700 dark:text-teal-300" disabled={busy} onClick={() => void prepare()}>
              {labels.export}
            </button>
            {exportData && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-md border px-2 py-2" onClick={() => void download()}>{labels.download}</button>
                <button type="button" className="rounded-md border px-2 py-2" onClick={async () => {
                  const copied = await copyToClipboard(exportData);
                  addToast(copied ? labels.copied : labels.failedCopy, copied ? 'success' : 'error');
                }}>{labels.copy}</button>
              </div>
            )}
          </div>
        )}
        <div className="space-y-2 border-t border-gray-200 pt-3 dark:border-white/10">
          <label className="block">
            {labels.openFile}
            <input
              type="file" accept=".json,application/json" disabled={busy}
              className="mt-1 block w-full min-w-0"
              onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) void openFile(file);
              }}
            />
          </label>
          <label className="block">
            {labels.paste}
            <textarea
              value={pasteData} disabled={busy}
              onChange={event => { setPasteData(event.target.value); inspect(event.target.value); }}
              className="mt-1 block h-20 w-full resize-y rounded-md border border-gray-300 p-2 dark:border-white/15 dark:bg-white/5"
            />
          </label>
          {preview && (
            <div aria-live="polite" className="break-words rounded-md bg-gray-50 p-2 dark:bg-white/5">
              <p className="font-semibold">{labels.preview}: {preview.name}</p>
              <p>{labels.counts(preview.tasks, preview.entries)}</p>
            </div>
          )}
          <button
            type="button" onClick={() => void restore()} disabled={!preview || busy}
            className="rounded-md bg-teal-700 px-2 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {labels.restore}
          </button>
        </div>
        {error && <p className="text-red-700 dark:text-red-300" role="alert">
          {error === 'storage' || error === 'read' || error === 'prepareFailed' ? labels[error] : labels.errors[error]}
        </p>}
      </GlassCard>
    </Accordion>
  );
});
