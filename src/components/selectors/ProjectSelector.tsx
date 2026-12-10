/**
 * Project selector with virtualized list
 * @module ProjectSelector
 * @author ssrjkk
 */

import { useState, useRef, useEffect } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { GlassCard, RippleButton, AutoResizeTextarea } from '../ui';
import { formatDate } from '../../lib';
import { validate, ProjectSchema } from '../../lib/validation';
import { t } from '../../lib/i18n';
import type { Project } from '../../types';

interface ProjectSelectorProps {
  projects: Project[];
  selectedProject: number | null;
  onSelect: (id: number | null) => void;
  onCreate: (name: string) => boolean | void | Promise<boolean>;
  onDelete: (id: number) => void;
  onSaveMemory: (memory: string) => void;
  memory: string;
  maxMemoryLength: number;
}

export function ProjectSelector({
  projects,
  selectedProject,
  onSelect,
  onCreate,
  onDelete,
  onSaveMemory,
  memory,
  maxMemoryLength
}: ProjectSelectorProps) {
  const [showNew, setShowNew] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [creating, setCreating] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [localMemory, setLocalMemory] = useState(memory);
  const parentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalMemory(memory);
  }, [memory]);

  const virtualizer = useVirtualizer({
    count: projects.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 72,
    overscan: 3,
  });

  const handleCreate = async () => {
    if (creating) return;
    const result = validate(ProjectSchema, { name: projectName.trim() });
    if (!result.success) {
      setNameError(result.error);
      return;
    }
    setNameError(null);
    setCreating(true);
    try {
      const saved = await onCreate((result.data as { name: string }).name);
      if (saved !== false) {
        setProjectName("");
        setShowNew(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleMemoryChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setLocalMemory(e.target.value);
    onSaveMemory(e.target.value);
  };

  return (
    <>
      <section className="workspace-rail-projects">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{t('project.select')}</h2>
          <RippleButton onClick={() => setShowNew(!showNew)} variant="secondary" className="!px-3 !py-1.5 !text-xs" aria-expanded={showNew} aria-label={t('project.newLabel')}>
            {t('project.newShort')}
          </RippleButton>
        </div>
        
        {showNew && (
          <div
            className="mb-4 space-y-2 animate-fadeIn"
          >
            <input
              type="text"
              value={projectName}
              onChange={e => { setProjectName(e.target.value); if (nameError) setNameError(null); }}
              onKeyDown={e => e.key === "Enter" && handleCreate()}
              placeholder={t('project.name')}
              aria-label={t('project.name')}
              aria-invalid={!!nameError}
              className="workspace-field w-full"
            />
            {nameError && (
              <p className="text-xs text-amber-400 animate-slideUp">{nameError}</p>
            )}
            <RippleButton onClick={handleCreate} disabled={creating} className="w-full !text-xs">
              {t('project.create')}
            </RippleButton>
          </div>
        )}

        {projects.length > 0 && (
          <button type="button" onClick={() => onSelect(null)} aria-pressed={selectedProject === null}
            className="desk-personal mb-2">{t('project.personal')}</button>
        )}
        <div
          ref={parentRef}
          className="max-h-64 overflow-y-auto"
        >
          {projects.length === 0 ? (
            <p className="text-xs text-(--workspace-muted) py-1.5">{t('project.none')}</p>
          ) : (
            <div
              style={{
                height: `${virtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {virtualizer.getVirtualItems().map((virtualRow) => {
                const p = projects[virtualRow.index]!;
                return (
                  <div
                    key={p.id}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                      paddingBottom: '0.5rem',
                    }}
                  >
                    <div className="project-row h-full" data-current={selectedProject === p.id}>
                      <button type="button" onClick={() => onSelect(p.id)} aria-label={t('project.selectNamed', { name: p.name })} aria-pressed={selectedProject === p.id}>
                        <span className="block truncate text-sm font-bold" title={p.name}>{p.name}</span>
                        <span className="block truncate text-xs text-(--workspace-muted)">{formatDate(p.updated_at)}</span>
                      </button>
                      <button type="button" onClick={() => onDelete(p.id)} aria-label={t('project.deleteNamed', { name: p.name })}
                        className="project-delete text-lg">×</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {selectedProject && (
        <div
          className="animate-fadeIn"
        >
          <GlassCard className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200">{t('project.notes')}</h3>
              <RippleButton onClick={() => onSaveMemory(localMemory)} variant="secondary" className="!px-2 !py-1 !text-xs">
                {t('common.save')}
              </RippleButton>
            </div>
            <AutoResizeTextarea
              value={localMemory}
              onChange={handleMemoryChange}
              placeholder={t('project.notesPlaceholder')}
              aria-label={t('project.notesLabel')}
              maxLength={maxMemoryLength}
              className="min-h-24"
            />
          </GlassCard>
        </div>
      )}
    </>
  );
}
