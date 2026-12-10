/**
 * Local snapshot controls. Hosted builds do not allow arbitrary cloud origins.
 */
import { useState } from 'react';
import { cloudSync } from '../../lib/cloudSync';
import { GlassCard, Accordion, useToast } from '../ui';

interface CloudSyncProps {
  onSync: () => Promise<boolean>;
  projectsCount: number;
  canSync: boolean;
}

export function CloudSync({ onSync, projectsCount, canSync }: CloudSyncProps) {
  const [saving, setSaving] = useState(false);
  const { addToast } = useToast();

  const handleSync = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (!await onSync()) throw new Error(cloudSync.getStatus().error ?? 'Could not save local snapshot');
      addToast('Local snapshot saved', 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not save local snapshot', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Accordion icon="☁️" title="Cloud Sync" subtitle="Local snapshot only">
      <GlassCard className="p-4 space-y-3">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Saves projects and their memory in this browser only. This snapshot does not include task history
          and is not sent to a cloud service. To move a project, use JSON export and import in Team Features.
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400">{projectsCount} projects</p>
        <button
          onClick={() => void handleSync()}
          disabled={!canSync || saving}
          className="px-3 py-1.5 text-xs bg-indigo-500/30 text-indigo-600 dark:text-indigo-300 rounded-lg hover:bg-indigo-500/50 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          {saving ? 'Saving...' : 'Save local snapshot'}
        </button>
      </GlassCard>
    </Accordion>
  );
}
