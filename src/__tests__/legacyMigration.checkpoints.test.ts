import { describe, it, expect, vi, afterEach } from 'vitest';
import { migrateLegacyStorage } from '../lib/legacyMigration';
import { STORAGE_KEYS } from '../lib/constants';
import { BackupService } from '../lib/backupService';
import { clearApiKey } from '../lib/encryption';

describe('durable legacy copy checkpoints', () => {
  afterEach(() => vi.restoreAllMocks());
  it('must not resurrect a previously-migrated backup after explicit deletion during partial migration', async () => {
    localStorage.setItem('qa-helper-backup-stale', '{"secret":"fixture"}');
    localStorage.setItem('qa-helper-backup-index', '[{"timestamp":"stale"}]');
    localStorage.setItem('qa-copilot-locale', 'ru');
    const oldWrite = localStorage.setItem;
    const quotaFault = vi.spyOn(localStorage,'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.locale) throw new DOMException('Full','QuotaExceededError');
      oldWrite(key, value);
    });
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'stale')).not.toBeNull();
    quotaFault.mockRestore();
    BackupService.deleteBackup('stale');
    expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'stale')).toBeNull();
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.locale)).toBe('ru');
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
    expect(localStorage.getItem(STORAGE_KEYS.backupPrefix + 'stale')).toBeNull();
  });


  it('does not resurrect a cleared API key when the final global flag could not be persisted', async () => {
    localStorage.setItem('qa-api-key', 'fixture-key');
    localStorage.setItem('qa-helper-salt', 'fixture-salt');
    localStorage.setItem('qa-helper-legacy-key', 'fixture-legacy-key');
    const oldWrite = localStorage.setItem;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.migrated) throw new DOMException('Full', 'QuotaExceededError');
      oldWrite(key, value);
    });
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBe('fixture-key');
    vi.restoreAllMocks();
    clearApiKey();
    await migrateLegacyStorage();
    for (const key of [STORAGE_KEYS.apiKey, STORAGE_KEYS.salt, STORAGE_KEYS.legacyKey]) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('qa-api-key')).toBe('fixture-key');
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
  });

  it('checkpoints an existing current value so deleting it cannot resurrect a conflicting legacy value', async () => {
    localStorage.setItem('qa-copilot-theme', 'light');
    localStorage.setItem(STORAGE_KEYS.theme, 'dark');
    localStorage.setItem('qa-copilot-locale', 'ru');
    const oldWrite = localStorage.setItem;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.locale) throw new DOMException('Full', 'QuotaExceededError');
      oldWrite(key, value);
    });
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark');
    vi.restoreAllMocks();
    localStorage.removeItem(STORAGE_KEYS.theme);
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.locale)).toBe('ru');
    expect(localStorage.getItem('qa-copilot-theme')).toBe('light');
  });

  it('does not copy a value when checkpoint reservation fails due to quota', async () => {
    localStorage.setItem('qa-copilot-theme', 'light');
    const checkpoint = 'drafter-legacy-copy-v1:' + STORAGE_KEYS.theme;
    const oldWrite = localStorage.setItem;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === checkpoint) throw new DOMException('Full', 'QuotaExceededError');
      oldWrite(key, value);
    });
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
    expect(localStorage.getItem('qa-copilot-theme')).toBe('light');
    vi.restoreAllMocks();
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
    expect(localStorage.getItem(checkpoint)).toBe('d');
  });

  it('rolls back only a newly inserted value if settling its reserved checkpoint fails', async () => {
    localStorage.setItem('qa-copilot-theme', 'light');
    localStorage.setItem('qa-copilot-locale', 'ru');
    const checkpoint = 'drafter-legacy-copy-v1:' + STORAGE_KEYS.theme;
    const oldWrite = localStorage.setItem;
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === checkpoint && value === 'd') throw new DOMException('Unavailable', 'SecurityError');
      oldWrite(key, value);
    });
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBeNull();
    expect(localStorage.getItem(checkpoint)).toBe('p');
    expect(localStorage.getItem(STORAGE_KEYS.locale)).toBe('ru');
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBeNull();
    expect(localStorage.getItem('qa-copilot-theme')).toBe('light');
    vi.restoreAllMocks();
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('light');
    expect(localStorage.getItem(checkpoint)).toBe('d');
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
  });
  it('rechecks target precedence after reserving a checkpoint', async () => {
    localStorage.setItem('qa-copilot-theme', 'light');
    const checkpoint = 'drafter-legacy-copy-v1:' + STORAGE_KEYS.theme;
    const oldWrite = localStorage.setItem;
    // Another writer creates the target during checkpoint reservation.
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      oldWrite(key, value);
      if (key === checkpoint && value === 'p') oldWrite(STORAGE_KEYS.theme, 'dark');
    });
    await migrateLegacyStorage();
    expect(localStorage.getItem(STORAGE_KEYS.theme)).toBe('dark');
    expect(localStorage.getItem(checkpoint)).toBe('d');
    expect(localStorage.getItem(STORAGE_KEYS.migrated)).toBe('true');
  });

});
