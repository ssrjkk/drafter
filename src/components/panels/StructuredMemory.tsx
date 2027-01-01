/**
 * Structured memory viewer and editor
 * @module StructuredMemory
 * @author ssrjkk
 */

import { useState, useEffect, useRef, memo, useMemo } from 'react';
import { MEMORY_CATEGORIES, type MemoryCategory, type MemoryEntry } from '../../types/memory';
import { GlassCard, Accordion, Input, Select } from '../ui';
import { t } from '../../lib/i18n';

interface StructuredMemoryProps {
  projectId: number;
  entries: MemoryEntry[];
  onAddEntry: (entry: Omit<MemoryEntry, 'id' | 'created_at' | 'updated_at'>) => Promise<boolean>;
  onDeleteEntry: (id: number) => void;
  onUpdateEntry: (id: number, updates: Partial<MemoryEntry>) => Promise<boolean>;
  isLoading?: boolean;
}

interface NoteDraft {
  selectedCategory: MemoryCategory | null;
  newKey: string;
  newValue: string;
  saving: boolean;
  failed: boolean;
}

const emptyDraft: NoteDraft = { selectedCategory: null, newKey: '', newValue: '', saving: false, failed: false };

export function StructuredMemory({ projectId, entries, onAddEntry, onDeleteEntry, onUpdateEntry }: StructuredMemoryProps) {
  const [drafts, setDrafts] = useState<Record<number, NoteDraft>>({});
  const pendingProjects = useRef(new Set<number>());
  const { selectedCategory, newKey, newValue, saving, failed } = drafts[projectId] ?? emptyDraft;
  const formDisabled = projectId <= 0 || saving;
  // Each async save updates only the draft of the project it started in.
  const updateDraft = (patch: Partial<NoteDraft>) => setDrafts(previous => ({
    ...previous,
    [projectId]: { ...(previous[projectId] ?? emptyDraft), ...patch },
  }));

  const handleAddEntry = async () => {
    if (formDisabled || !selectedCategory || !newValue.trim() || pendingProjects.current.has(projectId)) return;
    pendingProjects.current.add(projectId);
    updateDraft({ saving: true, failed: false });
    try {
      const saved = await onAddEntry({
        project_id: projectId,
        category: selectedCategory,
        key: newKey.trim() || 'entry',
        value: newValue.trim(),
        confidence: 0.8,
      });
      if (saved) updateDraft({ newKey: '', newValue: '' });
      else updateDraft({ failed: true });
    } catch {
      updateDraft({ failed: true });
    } finally {
      pendingProjects.current.delete(projectId);
      updateDraft({ saving: false });
    }
  };

  const projectEntries = useMemo(() => entries.filter(e => projectId > 0 && e.project_id === projectId), [entries, projectId]);
  const filteredEntries = selectedCategory
    ? projectEntries.filter(e => e.category === selectedCategory)
    : projectEntries;

  const groupedEntries = useMemo(() => Object.fromEntries(
    MEMORY_CATEGORIES.map(cat => [cat.id, projectEntries.filter(e => e.category === cat.id)])
  ) as Record<MemoryCategory, MemoryEntry[]>, [projectEntries]);

  return (
    <Accordion
      title={t('memory.title')}
      subtitle={projectEntries.length ? undefined : t('memory.emptyShort')}
      badge={projectEntries.length > 0 ? projectEntries.length : undefined}
    >
      <p className="mb-2 px-1 text-xs text-gray-600 dark:text-gray-400">{t('memory.structuredUsage')}</p>
      <GlassCard className="p-4 space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('memory.filterLabel')}>
          <button
            onClick={() => updateDraft({ selectedCategory: null })}
            disabled={formDisabled}
            className={`px-3 py-1.5 text-xs rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
              !selectedCategory
                ? 'bg-indigo-500/30 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30'
                : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
            }`}
          >
            {t('memory.all')} ({projectEntries.length})
          </button>
          {MEMORY_CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => updateDraft({ selectedCategory: cat.id })}
              disabled={formDisabled}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                selectedCategory === cat.id
                  ? 'bg-indigo-500/30 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              <span aria-hidden="true">{cat.icon}</span> {cat.label} ({groupedEntries[cat.id].length})
            </button>
          ))}
        </div>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {filteredEntries.length === 0 ? (
            <p className="text-center text-gray-500 text-sm py-4">
              {t('memory.empty')}
            </p>
          ) : (
            filteredEntries.map(entry => (
              <MemoryEntryItem
                key={entry.id}
                entry={entry}
                onDelete={() => onDeleteEntry(entry.id)}
                onUpdate={(updates) => onUpdateEntry(entry.id, updates)}
              />
            ))
          )}
        </div>

        <div className="border-t border-gray-200 dark:border-white/10 pt-4">
          <p className="text-xs text-gray-500 mb-2">{t('memory.addEntry')}</p>
          <div className="flex flex-wrap gap-2">
            <Select
              value={selectedCategory || ''}
              disabled={formDisabled}
              onChange={e => {
                const val = e.target.value;
                if (MEMORY_CATEGORIES.some(c => c.id === val)) updateDraft({ selectedCategory: val as MemoryCategory });
              }}
              aria-label={t('memory.category')}
            >
              <option value="">{t('memory.categoryPlaceholder')}</option>
              {MEMORY_CATEGORIES.map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {cat.label}
                </option>
              ))}
            </Select>
            <Input
              value={newKey}
              disabled={formDisabled}
              onChange={e => updateDraft({ newKey: e.target.value })}
              placeholder={t('memory.key')}
              aria-label={t('memory.keyLabel')}
              className="flex-1 min-w-24"
            />
            <Input
              value={newValue}
              disabled={formDisabled}
              onChange={e => updateDraft({ newValue: e.target.value })}
              placeholder={t('memory.value')}
              aria-label={t('memory.valueLabel')}
              className="flex-[2] min-w-32"
            />
            <button
              onClick={() => void handleAddEntry()}
              disabled={formDisabled || !selectedCategory || !newValue.trim()}
              className="px-4 py-2 bg-indigo-500/30 text-indigo-600 dark:text-indigo-300 rounded-lg text-sm hover:bg-indigo-500/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              {t('memory.add')}
            </button>
          </div>
          {failed && <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">{t('memory.noteSaveFailed')}</p>}
        </div>
      </GlassCard>
    </Accordion>
  );
}

function MemoryEntryItemInner({
  entry,
  onDelete,
  onUpdate,
}: {
  entry: MemoryEntry;
  onDelete: () => void;
  onUpdate: (updates: Partial<MemoryEntry>) => Promise<boolean>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(entry.value);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editFailed, setEditFailed] = useState(false);
  const pendingEdit = useRef(false);
  const editActive = useRef(false);
  const category = MEMORY_CATEGORIES.find(c => c.id === entry.category);

  useEffect(() => {
    if (!isEditing) setEditValue(entry.value);
  }, [entry.value, isEditing]);

  const beginEditing = () => {
    editActive.current = true;
    setEditFailed(false);
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!editActive.current || pendingEdit.current) return;
    const value = editValue;
    if (!value.trim()) {
      editActive.current = false;
      setIsEditing(false);
      return;
    }
    pendingEdit.current = true;
    setSavingEdit(true);
    setEditFailed(false);
    try {
      if (await onUpdate({ value })) {
        // Closing the focused input can emit a late blur; ignore that second save.
        editActive.current = false;
        setIsEditing(false);
      } else setEditFailed(true);
    } catch {
      setEditFailed(true);
    } finally {
      pendingEdit.current = false;
      setSavingEdit(false);
    }
  };

  return (
    <div
      className="flex items-start gap-2 p-2 bg-gray-50 dark:bg-white/5 rounded-lg group"
    >
      <span className="text-sm mt-0.5" aria-hidden="true">{category?.icon}</span>
      <div className="flex-1 min-w-0">
        {entry.key !== 'entry' && entry.key !== category?.id && (
          <p className="text-xs text-indigo-600 dark:text-indigo-400">{entry.key}</p>
        )}
        {isEditing ? (
          <textarea
            rows={Math.min(5, editValue.split('\n').length)}
            value={editValue}
            disabled={savingEdit}
            onChange={e => setEditValue(e.target.value)}
            onBlur={() => void handleSave()}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSave();
              }
            }}
            aria-label={t('memory.editValue', { key: entry.key })}
            className="workspace-field w-full resize-y rounded-md border border-indigo-500/30 bg-transparent px-2 py-1 text-sm"
            autoFocus
          />
        ) : (
          <p
            className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300 cursor-pointer hover:text-gray-900 dark:hover:text-white"
            onClick={beginEditing}
            role="button"
            tabIndex={0}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                // Do not insert the activation key into the newly focused editor.
                e.preventDefault();
                beginEditing();
              }
            }}
          >
            {entry.value}
          </p>
        )}
        {isEditing && editFailed && <p role="alert" className="mt-1 text-xs text-red-700 dark:text-red-300">{t('memory.noteSaveFailed')}</p>}
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="text-[10px] text-gray-400 dark:text-gray-600">
          {Math.round(entry.confidence * 100)}%
        </span>
        <button
          onClick={onDelete}
          disabled={savingEdit}
          className="p-1 text-gray-500 hover:text-red-400 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
          aria-label={t('memory.deleteEntry')}
        >
          ×
        </button>
      </div>
    </div>
  );
}

const MemoryEntryItem = memo(MemoryEntryItemInner, (prev, next) =>
  prev.entry.id === next.entry.id &&
  prev.entry.project_id === next.entry.project_id &&
  prev.entry.key === next.entry.key &&
  prev.entry.value === next.entry.value &&
  prev.entry.confidence === next.entry.confidence &&
  prev.entry.category === next.entry.category,
);
