import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MemoryEntry } from '../types/memory';

function mockLocalStorage() {
  const store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value; }),
    removeItem: vi.fn((key: string) => { delete store[key]; }),
    clear: vi.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
    get store() { return store; },
  };
}

describe('BackupService', () => {
  let ls: ReturnType<typeof mockLocalStorage>;

  beforeEach(() => {
    ls = mockLocalStorage();
    Object.defineProperty(globalThis, 'localStorage', { value: ls, writable: true });
  });

  it('removes a migrated timestamp without rewriting unrelated metadata or deleting the index key', async () => {
    const { BackupService } = await import('../lib/backupService');
    const { STORAGE_KEYS: keys } = await import('../lib/constants');
    const retained = { timestamp: 'keep', label: 'legacy information' };
    ls.setItem(keys.backupIndex, JSON.stringify([{ timestamp: 'old' }, retained]));
    ls.setItem(keys.backupPrefix + 'old', 'remove');
    ls.setItem(keys.backupPrefix + 'keep', 'preserve');
    BackupService.deleteBackup('index');
    expect(JSON.parse(ls.getItem(keys.backupIndex)!)).toHaveLength(2);
    BackupService.deleteBackup('old');
    expect(ls.getItem(keys.backupPrefix + 'old')).toBeNull();
    expect(ls.getItem(keys.backupPrefix + 'keep')).toBe('preserve');
    expect(JSON.parse(ls.getItem(keys.backupIndex)!)).toEqual([retained]);
  });

  it('keeps the payload when the index cannot be decoded or committed', async () => {
    const { BackupService } = await import('../lib/backupService');
    const { STORAGE_KEYS: keys } = await import('../lib/constants');
    ls.setItem(keys.backupPrefix + 'old', 'preserve');
    for (const invalid of ['{', '[null]']) {
      ls.setItem(keys.backupIndex, invalid);
      BackupService.deleteBackup('old');
      expect(ls.getItem(keys.backupPrefix + 'old')).toBe('preserve');
    }
    ls.setItem(keys.backupIndex, '[{"timestamp":"old"}]');
    ls.setItem.mockImplementationOnce(() => { throw new Error('quota'); });
    BackupService.deleteBackup('old');
    expect(ls.getItem(keys.backupPrefix + 'old')).toBe('preserve');
  });

  it('creates and lists backups', async () => {
    const { BackupService } = await import('../lib/backupService');
    const projects = [{ id: 1, name: 'P1', created_at: '2025-01-01', updated_at: '2025-01-01' }];
    const entries: MemoryEntry[] = [{ id: 1, project_id: 1, category: 'bug_patterns', key: 'k', value: 'v', confidence: 0.9, created_at: '2025-01-01', updated_at: '2025-01-01' }];

    const meta = BackupService.createBackup(projects, entries);
    expect(meta).not.toBeNull();
    expect(meta!.projectsCount).toBe(1);
    expect(meta!.memoryCount).toBe(1);

    const list = BackupService.listBackups();
    expect(list).toHaveLength(1);
  });

  it('restores backup with valid checksum', async () => {
    const { BackupService } = await import('../lib/backupService');
    const projects = [{ id: 1, name: 'P1', created_at: '2025-01-01', updated_at: '2025-01-01' }];
    const entries: MemoryEntry[] = [{ id: 1, project_id: 1, category: 'bug_patterns', key: 'k', value: 'v', confidence: 0.9, created_at: '2025-01-01', updated_at: '2025-01-01' }];

    const meta = BackupService.createBackup(projects, entries);
    const restored = BackupService.restoreBackup(meta!.timestamp);
    expect(restored).not.toBeNull();
    expect(restored!.projects).toEqual(projects);
  });

  it('limits backups to MAX_BACKUPS', async () => {
    const { BackupService } = await import('../lib/backupService');
    for (let i = 0; i < 7; i++) {
      BackupService.createBackup([], []);
    }
    expect(BackupService.listBackups().length).toBeLessThanOrEqual(5);
  });

  it('deleteBackup removes from index', async () => {
    const { BackupService } = await import('../lib/backupService');
    const meta = BackupService.createBackup([], []);
    if (meta) BackupService.deleteBackup(meta.timestamp);
    expect(BackupService.listBackups()).toHaveLength(0);
  });

  it('resolveConflict picks newer by updated_at', async () => {
    const { BackupService } = await import('../lib/backupService');
    const local = [{ id: 1, name: 'Old', created_at: '2025-01-01', updated_at: '2025-01-01' }];
    const remote = [{ id: 1, name: 'New', created_at: '2025-01-01', updated_at: '2025-06-01' }];
    const result = BackupService.resolveConflict(local, [], remote, []);
    expect(result.projects[0]!.name).toBe('New');
  });

  it('does not report success or overwrite the last backup when index persistence fails', async () => {
    const { BackupService } = await import('../lib/backupService');
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const first = BackupService.createBackup([], []);
      expect(first).not.toBeNull();
      const originalSet = ls.setItem.getMockImplementation()!;
      ls.setItem.mockImplementation((key, value) => {
        if (key === 'drafter-backup-index') throw new DOMException('Quota', 'QuotaExceededError');
        originalSet(key, value);
      });
      expect(BackupService.createBackup([{ id: 1, name: 'P', created_at: '', updated_at: '' }], [])).toBeNull();
      expect(BackupService.listBackups()).toEqual([first]);
      expect(BackupService.restoreBackup(first!.timestamp)).toEqual({ projects: [], memoryEntries: [] });
    } finally {
      vi.useRealTimers();
    }
  });

  it('assigns distinct backups created in the same millisecond', async () => {
    const { BackupService } = await import('../lib/backupService');
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
      const first = BackupService.createBackup([], []);
      const second = BackupService.createBackup([], []);
      expect(first?.timestamp).not.toBe(second?.timestamp);
      expect(BackupService.listBackups()).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });


  it('retries unchanged data after a failed automatic backup', async () => {
    const { BackupService } = await import('../lib/backupService');
    const create = vi.spyOn(BackupService, 'createBackup').mockReturnValueOnce(null);
    vi.useFakeTimers();
    try {
      BackupService.startAutoBackup(() => ({
        projects: [{ id: 123, name: 'Pending', created_at: '', updated_at: '' }],
        memoryEntries: [],
      }));
      vi.advanceTimersByTime(5 * 60 * 1000);
      expect(create).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(5 * 60 * 1000);
      expect(create).toHaveBeenCalledTimes(2);
      expect(BackupService.listBackups()).toHaveLength(1);
    } finally {
      BackupService.stopAutoBackup();
      create.mockRestore();
      vi.useRealTimers();
    }
  });

  it('preserves a good backup when the persisted index has a malformed row', async () => {
    const { BackupService } = await import('../lib/backupService');
    const first = BackupService.createBackup([], []);
    const key = `drafter-backup-${first!.timestamp}`;
    const original = ls.getItem(key);
    ls.setItem('drafter-backup-index', '[null]');
    expect(BackupService.createBackup([], [])).toBeNull();
    BackupService.deleteBackup(first!.timestamp);
    expect(ls.getItem('drafter-backup-index')).toBe('[null]');
    expect(ls.getItem(key)).toBe(original);
  });

  it('does not evict a restorable backup referenced twice by a damaged index', async () => {
    const { BackupService } = await import('../lib/backupService');
    const projects = [{ id: 42, name: 'Keep me', created_at: '2025-01-01', updated_at: '2025-01-01' }];
    const kept = BackupService.createBackup(projects, [])!;
    const index = [kept, ...Array.from({ length: 3 }, () => BackupService.createBackup([], [])!), kept];
    const oldIndex = JSON.stringify(index);
    ls.setItem('drafter-backup-index', oldIndex);
    const result = BackupService.createBackup([], []);
    expect(BackupService.restoreBackup(kept.timestamp)).toEqual({ projects, memoryEntries: [] });
    expect(result).toBeNull();
    expect(ls.getItem('drafter-backup-index')).toBe(oldIndex);
  });

  it('returns null for a syntactically valid backup with missing metadata', async () => {
    const { BackupService } = await import('../lib/backupService');
    const first = BackupService.createBackup([], []);
    ls.setItem(`drafter-backup-${first!.timestamp}`, '{"projects":[],"memoryEntries":[]}');
    expect(BackupService.restoreBackup(first!.timestamp)).toBeNull();
  });

  it('detects in-place edits in data returned by the automatic backup reader', async () => {
    const { BackupService } = await import('../lib/backupService');
    const projects = [{ id: 987, name: 'Original', created_at: '', updated_at: '' }];
    vi.useFakeTimers();
    try {
      BackupService.startAutoBackup(() => ({ projects, memoryEntries: [] }));
      vi.advanceTimersByTime(5 * 60 * 1000);
      expect(BackupService.listBackups()).toHaveLength(1);
      projects[0]!.name = 'Updated';
      vi.advanceTimersByTime(5 * 60 * 1000);
      const index = BackupService.listBackups();
      expect(index).toHaveLength(2);
      expect(BackupService.restoreBackup(index[0]!.timestamp)?.projects[0]?.name).toBe('Updated');
    } finally {
      BackupService.stopAutoBackup();
      vi.useRealTimers();
    }
  });
});
