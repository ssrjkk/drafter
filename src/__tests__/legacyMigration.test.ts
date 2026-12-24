import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { migrateLocalStorageKeys, migrateLegacyStorage } from '../lib/legacyMigration';
import { STORAGE_KEYS } from '../lib/constants';

describe('legacyMigration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe('migrateLocalStorageKeys()', () => {
    it('copies legacy keys to their renamed counterparts', () => {
      localStorage.setItem('qa-api-key', 'encrypted-key');
      localStorage.setItem('qa-copilot-theme', 'light');
      localStorage.setItem('qa-copilot-locale', 'ru');

      migrateLocalStorageKeys();

      expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBe('encrypted-key');
      expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
      expect(localStorage.getItem(STORAGE_KEYS.locale)).toBe('ru');
    });

    it('never overwrites a value that already exists under the new key', () => {
      localStorage.setItem('qa-api-key', 'old');
      localStorage.setItem(STORAGE_KEYS.apiKey, 'current');

      migrateLocalStorageKeys();

      expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBe('current');
    });

    it('moves backup entries along with the backup index', () => {
      localStorage.setItem('qa-helper-backup-a', '{"id":"a"}');
      localStorage.setItem('qa-helper-backup-b', '{"id":"b"}');
      localStorage.setItem('qa-helper-backup-index', '["a","b"]');

      migrateLocalStorageKeys();

      expect(localStorage.getItem(`${STORAGE_KEYS.backupPrefix}a`)).toBe('{"id":"a"}');
      expect(localStorage.getItem(`${STORAGE_KEYS.backupPrefix}b`)).toBe('{"id":"b"}');
      expect(localStorage.getItem(STORAGE_KEYS.backupIndex)).toBe('["a","b"]');
    });

    it('reports how many values were migrated', () => {
      expect(migrateLocalStorageKeys()).toBe(0);
      localStorage.setItem('qa-api-key', 'x');
      expect(migrateLocalStorageKeys()).toBe(1);
    });

    it('is a no-op when there is nothing to migrate', () => {
      localStorage.setItem(STORAGE_KEYS.theme, 'dark');
      expect(migrateLocalStorageKeys()).toBe(0);
      expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark');
    });
  });

  describe('migrateLegacyStorage()', () => {
    it('migrates localStorage on first run and sets the flag', async () => {
      localStorage.setItem('qa-copilot-theme', 'light');

      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
    });

    it('retries a quota-failed key without overwriting successful copies', async () => {
      localStorage.setItem('qa-copilot-theme', 'light');
      localStorage.setItem('qa-copilot-locale', 'ru');
      const original = localStorage.setItem;
      const write = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
        if (key === STORAGE_KEYS.locale) throw new DOMException('Full', 'QuotaExceededError');
        original(key, value);
      });

      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
      expect(localStorage.getItem(STORAGE_KEYS.locale)).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();

      write.mockRestore();
      localStorage.setItem(STORAGE_KEYS.theme, 'dark');
      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark');
      expect(localStorage.getItem(STORAGE_KEYS.locale)).toBe('ru');
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
    });

    it('tries other backup entries and retries failed copies without replacing current backups', async () => {
      localStorage.setItem('qa-helper-backup-a', 'old-a');
      localStorage.setItem('qa-helper-backup-b', 'old-b');
      localStorage.setItem('qa-helper-backup-c', 'old-c');
      const original = localStorage.setItem;
      const write = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
        if (key === STORAGE_KEYS.backupPrefix + 'b') throw new DOMException('Full', 'QuotaExceededError');
        original(key, value);
      });

      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'a')).toBe('old-a');
      expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'b')).toBeNull();
      expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'c')).toBe('old-c');
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();

      write.mockRestore();
      localStorage.setItem(STORAGE_KEYS.backupPrefix + 'a', 'new-a');
      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'a')).toBe('new-a');
      expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'b')).toBe('old-b');
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
    });

    it('does not mark an inaccessible IndexedDB open as migrated', async () => {
      const open = vi.fn(() => { throw new DOMException('Blocked', 'SecurityError'); });
      vi.stubGlobal('indexedDB', { open });

      await migrateLegacyStorage();

      expect(open).toHaveBeenCalled();
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
    });

    it('releases a late connection after an IndexedDB open was blocked', async () => {
      type OpenRequest = {
        onblocked?: () => void;
        onsuccess?: () => void;
        result: { close: () => void };
      };
      const requests: OpenRequest[] = [];
      const open = vi.fn(() => {
        const request: OpenRequest = { result: { close: vi.fn() } };
        requests.push(request);
        queueMicrotask(() => request.onblocked?.());
        return request;
      });
      vi.stubGlobal('indexedDB', { open });

      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
      expect(requests).toHaveLength(2);
      for (const request of requests) {
        request.onsuccess?.();
        expect(request.result.close).toHaveBeenCalledOnce();
      }
    });

    it('does not wait indefinitely for a queued open that emits no events', async () => {
      vi.useFakeTimers();
      const request = { result: { close: vi.fn() }, onsuccess: undefined as (() => void) | undefined };
      const open = vi.fn(() => request);
      vi.stubGlobal('indexedDB', { open });

      const migration = migrateLegacyStorage();
      await vi.advanceTimersByTimeAsync(10_000);
      await migration;

      expect(open).toHaveBeenCalledTimes(2);
      expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
      request.onsuccess?.();
      expect(request.result.close).toHaveBeenCalledOnce();
    });

    it('short-circuits once the migration flag is set', async () => {
      localStorage.setItem(STORAGE_KEYS.migrated, 'true');
      localStorage.setItem('qa-copilot-theme', 'light');

      await migrateLegacyStorage();

      expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull();
    });
  });
});
