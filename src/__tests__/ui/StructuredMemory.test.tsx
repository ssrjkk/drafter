import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StructuredMemory } from '../../components/panels/StructuredMemory';
import { useMemoryEntries } from '../../hooks/useMemoryEntries';
import type { useDatabase } from '../../hooks/useDatabase';
import { parseProjectBackup } from '../../lib/projectBackup';
import { setLocale } from '../../lib/i18n';
import { useAppStore } from '../../store/useAppStore';
import type { MemoryEntry } from '../../types/memory';

function fixtureDb() {
  return {
    createMemoryEntry: vi.fn<ReturnType<typeof useDatabase>['createMemoryEntry']>(),
    updateMemoryEntry: vi.fn<ReturnType<typeof useDatabase>['updateMemoryEntry']>(),
    deleteMemoryEntry: vi.fn<ReturnType<typeof useDatabase>['deleteMemoryEntry']>(),
    getMemoryEntries: vi.fn(() => []),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

const original: MemoryEntry = {
  id: 12, project_id: 1, category: 'custom', key: 'note', value: 'Original note',
  confidence: 0.8, created_at: '', updated_at: '',
};

function Harness({ projectId, db, entries = [] }: {
  projectId: number | null;
  db: ReturnType<typeof fixtureDb>;
  entries?: MemoryEntry[];
}) {
  const handlers = useMemoryEntries(projectId, db as unknown as ReturnType<typeof useDatabase>);
  return (
    <StructuredMemory
      projectId={projectId ?? 0}
      entries={entries}
      onAddEntry={handlers.handleAddEntry}
      onDeleteEntry={handlers.handleDeleteEntry}
      onUpdateEntry={handlers.handleUpdateEntry}
    />
  );
}

function openNotes() {
  fireEvent.click(screen.getByRole('button', { name: /Structured Memory/ }));
}
const category = () => screen.getByLabelText('Memory category') as HTMLSelectElement;
const keyInput = () => screen.getByLabelText('Memory entry key') as HTMLInputElement;
const valueInput = () => screen.getByLabelText('Memory entry value') as HTMLInputElement;
const addButton = () => screen.getByRole('button', { name: 'Add' }) as HTMLButtonElement;
function fillDraft(key: string, value: string) {
  fireEvent.change(category(), { target: { value: 'custom' } });
  fireEvent.change(keyInput(), { target: { value: key } });
  fireEvent.change(valueInput(), { target: { value } });
}

describe('local project note drafts', () => {
  beforeEach(() => {
    setLocale('en');
    useAppStore.setState({ selectedProject: 1, memoryEntries: [] });
  });
  afterEach(() => {
    cleanup();
    useAppStore.setState({ selectedProject: null, memoryEntries: [] });
  });

  it('keeps a new note until storage acknowledges it and retains the draft on failure', async () => {
    const db = fixtureDb();
    const pending = deferred<number>();
    db.createMemoryEntry.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(42);
    render(<Harness projectId={1} db={db} />);
    openNotes();
    fillDraft('Requirements', 'Keep the exact local note');
    fireEvent.click(addButton());
    expect(valueInput().value).toBe('Keep the exact local note');
    expect(keyInput().value).toBe('Requirements');
    expect(addButton().disabled).toBe(true);
    fireEvent.click(addButton());
    expect(db.createMemoryEntry).toHaveBeenCalledTimes(1);
    await act(async () => { pending.resolve(-1); await pending.promise; });
    expect(valueInput().value).toBe('Keep the exact local note');
    expect(keyInput().value).toBe('Requirements');
    expect(screen.getByRole('alert')).not.toBeNull();
    expect(addButton().disabled).toBe(false);
    fireEvent.click(addButton());
    await waitFor(() => { expect(valueInput().value).toBe(''); expect(keyInput().value).toBe(''); });
    expect(db.createMemoryEntry).toHaveBeenCalledTimes(2);
    expect(db.createMemoryEntry).toHaveBeenLastCalledWith(expect.objectContaining({
      project_id: 1, category: 'custom', key: 'Requirements', value: 'Keep the exact local note',
    }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps project drafts separate across switches and asynchronous saves', async () => {
    const db = fixtureDb();
    const pending = deferred<number>();
    db.createMemoryEntry.mockReturnValueOnce(pending.promise);
    const view = render(<Harness projectId={1} db={db} />);
    openNotes();
    const go = (id: number) => {
      act(() => { useAppStore.setState({ selectedProject: id }); view.rerender(<Harness projectId={id} db={db} />); });
    };
    fillDraft('A key', 'A draft');
    go(2);
    expect(keyInput().value).toBe('');
    expect(valueInput().value).toBe('');
    fillDraft('B key', 'B draft');
    go(1);
    expect(keyInput().value).toBe('A key');
    expect(valueInput().value).toBe('A draft');
    fireEvent.click(addButton());
    go(2);
    expect(valueInput().value).toBe('B draft');
    await act(async () => { pending.resolve(42); await pending.promise; });
    expect(valueInput().value).toBe('B draft');
    expect(keyInput().value).toBe('B key');
    go(1);
    expect(valueInput().value).toBe('');
    expect(db.createMemoryEntry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      project_id: 1, key: 'A key', value: 'A draft',
    }));
  });

  it('does not allow adding project notes in personal mode', () => {
    const db = fixtureDb();
    useAppStore.setState({ selectedProject: null });
    render(<Harness projectId={null} db={db} />);
    openNotes();
    expect(category().disabled).toBe(true);
    expect(valueInput().disabled).toBe(true);
    expect(addButton().disabled).toBe(true);
    expect(db.createMemoryEntry).not.toHaveBeenCalled();
  });

  it('retains an edited note when persistence fails and closes only on successful retry', async () => {
    const db = fixtureDb();
    const pending = deferred<boolean>();
    db.updateMemoryEntry.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(true);
    render(<Harness projectId={1} db={db} entries={[original]} />);
    openNotes();
    fireEvent.click(screen.getByRole('button', { name: 'Original note' }));
    const input = () => screen.getByLabelText('Edit value for note') as HTMLInputElement;
    fireEvent.change(input(), { target: { value: 'Edited local note' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(input().value).toBe('Edited local note');
    expect(input().disabled).toBe(true);
    fireEvent.blur(input());
    expect(db.updateMemoryEntry).toHaveBeenCalledTimes(1);
    await act(async () => { pending.resolve(false); await pending.promise; });
    expect(input().value).toBe('Edited local note');
    expect(input().disabled).toBe(false);
    expect(screen.getByRole('alert')).not.toBeNull();
    fireEvent.keyDown(input(), { key: 'Enter' });
    await waitFor(() => expect(screen.queryByLabelText('Edit value for note')).toBeNull());
    expect(db.updateMemoryEntry).toHaveBeenCalledTimes(2);
    expect(db.updateMemoryEntry).toHaveBeenLastCalledWith(original.id, { value: 'Edited local note' });
  });

  it('preserves line breaks when editing a note restored from a portable backup', async () => {
    const db = fixtureDb();
    db.updateMemoryEntry.mockResolvedValue(true);
    const value = '  Check the title\n  Then check the body';
    const backup = parseProjectBackup(JSON.stringify({
      project: { name: 'Local notebook' },
      memoryEntries: [{ category: 'custom', key: 'note', value }],
    }));
    render(<Harness projectId={1} db={db} entries={[{ ...original, ...backup.entries[0] }]} />);
    openNotes();
    fireEvent.click(screen.getByRole('button', { name: /Check the title/ }));
    const editor = screen.getByLabelText('Edit value for note') as HTMLTextAreaElement;
    expect(editor.value).toBe(value);
    fireEvent.keyDown(editor, { key: 'Enter', shiftKey: true });
    expect(db.updateMemoryEntry).not.toHaveBeenCalled();
    const edited = editor.value + '\nKeep this last line';
    fireEvent.change(editor, { target: { value: edited } });
    fireEvent.keyDown(editor, { key: 'Enter' });
    await waitFor(() => expect(screen.queryByLabelText('Edit value for note')).toBeNull());
    expect(db.updateMemoryEntry).toHaveBeenCalledExactlyOnceWith(original.id, { value: edited });
  });

  it('hides stale rows belonging to a different selected project', () => {
    const db = fixtureDb();
    useAppStore.setState({ selectedProject: 2 });
    const own = { ...original, id: 13, project_id: 2, value: 'Project B note' };
    render(<Harness projectId={2} db={db} entries={[original, own]} />);
    openNotes();
    expect(screen.queryByText('Original note')).toBeNull();
    expect(screen.getByText('Project B note')).not.toBeNull();
  });
});
