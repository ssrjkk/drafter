/**
 * Team collaboration features
 * @module TeamFeatures
 * @author ssrjkk
 */

import { memo, useState } from 'react';
import { GlassCard, Accordion, Tabs, TabPanel, useToast } from '../ui';
import type { Project } from '../../types';

interface TeamFeaturesProps {
  currentProject: Project | null;
  onExportForTeam: (project: Project) => string;
  onImportFromTeam: (data: string) => Promise<boolean>;
}

export const TeamFeatures = memo(function TeamFeatures({
  currentProject,
  onExportForTeam,
  onImportFromTeam,
}: TeamFeaturesProps) {
  const [activeTab, setActiveTab] = useState('collaborate');
  const [exportData, setExportData] = useState('');
  const [importData, setImportData] = useState('');
  const [importError, setImportError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { addToast } = useToast();

  const handleExport = () => {
    if (!currentProject) return;
    const data = onExportForTeam(currentProject);
    setExportData(data);
  };

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportData);
      addToast('Export copied to clipboard', 'success');
    } catch {
      addToast('Failed to copy export', 'error');
    }
  };

  const handleDownloadExport = () => {
    const blob = new Blob([exportData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentProject?.name.replace(/\s+/g, '_') || 'project'}_export.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  const handleImport = async () => {
    if (!importData.trim()) return;
    setIsLoading(true);
    setImportError('');
    try {
      const success = await onImportFromTeam(importData);
      if (success) {
        setImportData('');
        addToast('Project imported successfully', 'success');
      } else {
        setImportError('Failed to import. Check the data format.');
      }
    } catch {
      setImportError('Invalid import data');
    } finally {
      setIsLoading(false);
    }
  };

  const tabs = [
    { id: 'collaborate', label: 'Export/Import', icon: '📦' },
  ];

  return (
    <Accordion
      icon="👥"
      title="Team Features"
      subtitle="Copy projects using JSON files"
    >
      <GlassCard className="p-4 space-y-4">
        <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

        <TabPanel tabId="collaborate" activeTab={activeTab}>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs text-gray-400">Export Project</p>
                {currentProject && (
                  <button
                    onClick={handleExport}
                    className="text-xs text-indigo-400 hover:text-indigo-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                  >
                    Generate
                  </button>
                )}
              </div>
              {exportData ? (
                <div className="space-y-2">
                  <textarea
                    value={exportData}
                    readOnly
                    aria-label="Exported project data"
                    className="w-full h-24 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-gray-400 resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleCopyExport}
                      className="flex-1 px-3 py-1.5 text-xs bg-white/5 text-gray-300 rounded-lg hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                    >
                      Copy
                    </button>
                    <button
                      onClick={handleDownloadExport}
                      className="flex-1 px-3 py-1.5 text-xs bg-indigo-500/30 text-indigo-300 rounded-lg hover:bg-indigo-500/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                    >
                      Download
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-500 py-2">
                  {currentProject ? 'Click "Generate" to export' : 'Select a project to export'}
                </p>
              )}
            </div>

            <div className="border-t border-white/10 pt-4">
              <p className="text-xs text-gray-400 mb-2">Import Project</p>
              <textarea
                value={importData}
                onChange={e => { setImportData(e.target.value); setImportError(''); }}
                placeholder="Paste exported project data to create a separate copy..."
                aria-label="Import project data"
                className="w-full h-24 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-gray-200 placeholder-gray-500 resize-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 focus:border-indigo-500/50"
              />
              {importError && (
                <p className="text-xs text-red-400 mt-1" role="alert">{importError}</p>
              )}
              <button
                onClick={handleImport}
                disabled={!importData.trim() || isLoading}
                className="w-full mt-2 px-4 py-2 bg-emerald-500/30 text-emerald-300 rounded-lg text-sm hover:bg-emerald-500/50 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
              >
                {isLoading ? 'Importing...' : 'Import Project'}
              </button>
            </div>
          </div>
        </TabPanel>
      </GlassCard>
    </Accordion>
  );
});
