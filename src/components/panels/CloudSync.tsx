/**
 * Local snapshot controls. Hosted builds do not allow arbitrary cloud origins.
 */
import { useState } from 'react';
import { getLocale } from '../../lib/i18n';
import { cloudSync } from '../../lib/cloudSync';
import { GlassCard, Accordion, useToast } from '../ui';

interface CloudSyncProps {
  onSync: () => Promise<boolean>;
  projectsCount: number;
  canSync: boolean;
}

const messages = {
  en: { title: 'Browser snapshot', subtitle: 'Notes only, on this device', save: 'Save local snapshot', saving: 'Saving…', saved: 'Local snapshot saved', failed: 'Could not save the local snapshot.', description: 'Stores project notes and memory unencrypted in this browser. It does not include task history and is not sent to a cloud service. Use Project backup for a portable file.', count: (n: number) => `${n} projects` },
  ru: { title: 'Снимок в браузере', subtitle: 'Заметки на этом устройстве', save: 'Сохранить локальный снимок', saving: 'Сохранение…', saved: 'Локальный снимок сохранён', failed: 'Не удалось сохранить локальный снимок.', description: 'Хранит заметки и память проекта в этом браузере без шифрования. Не включает историю задач и не отправляется в облако. Файл для переноса можно сделать в разделе «Копия проекта».', count: (n: number) => `Проекты: ${n}` },
  uk: { title: 'Знімок у браузері', subtitle: 'Нотатки на цьому пристрої', save: 'Зберегти локальний знімок', saving: 'Збереження…', saved: 'Локальний знімок збережено', failed: 'Не вдалося зберегти локальний знімок.', description: 'Зберігає нотатки й пам’ять проєкту в цьому браузері без шифрування. Не містить історії завдань і не надсилається до хмари. Файл для перенесення можна створити в розділі «Копія проєкту».', count: (n: number) => `Проєкти: ${n}` },
};

export function CloudSync({ onSync, projectsCount, canSync }: CloudSyncProps) {
  const labels = messages[getLocale()];
  const [saving, setSaving] = useState(false);
  const { addToast } = useToast();

  const handleSync = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (await onSync()) addToast(labels.saved, 'success');
      else addToast(cloudSync.getStatus().error ?? labels.failed, 'error');
    } catch {
      addToast(labels.failed, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Accordion title={labels.title} subtitle={labels.subtitle}>
      <GlassCard className="p-4 space-y-3">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {labels.description}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">{labels.count(projectsCount)}</p>
        <button
          onClick={() => void handleSync()}
          disabled={!canSync || saving}
          className="px-3 py-1.5 text-xs bg-indigo-500/30 text-indigo-600 dark:text-indigo-300 rounded-lg hover:bg-indigo-500/50 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          {saving ? labels.saving : labels.save}
        </button>
      </GlassCard>
    </Accordion>
  );
}
