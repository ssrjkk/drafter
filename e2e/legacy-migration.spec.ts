import { test, expect, type Page } from '@playwright/test';

async function seed(page: Page, fault: 'quota' | 'open' | 'write' | 'checkpoint') {
  // Same origin as the app, but without running its migration before seeding.
  await page.route('**/migration-fixture', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Migration fixture</title>',
  }));
  await page.goto('/migration-fixture');
  await page.evaluate(async mode => {
    sessionStorage.setItem('migration-test-fault', mode);
    localStorage.setItem('qa-helper-backup-a', 'old-a');
    localStorage.setItem('qa-helper-backup-b', 'old-b');

    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('qa-helper-db', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('database');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('database', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore('database').put('legacy-a', 'migration-fixture-a');
        tx.objectStore('database').put('legacy-b', 'migration-fixture-b');
      });
    } finally {
      db.close();
    }
  }, fault);

  // These deterministic faults exercise the real browser storage APIs and
  // actual startup path, without depending on the browser's physical quota.
  await page.addInitScript(() => {
    const mode = sessionStorage.getItem('migration-test-fault');
    if (mode === 'quota') {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'drafter-backup-b') throw new DOMException('Full', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    }
    if (mode === 'open') {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, version?) {
        if (name === 'qa-helper-db') throw new DOMException('Unavailable', 'SecurityError');
        return open.call(this, name, version);
      };
    }
    if (mode === 'write' || mode === 'checkpoint') {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key?) {
        if (this.transaction.db.name === 'drafter-db' && (
          (mode === 'write' && key === 'migration-fixture-b') ||
          (mode === 'checkpoint' && Array.isArray(key) && key[0] === 'drafter-legacy-copy')
        )) {
          throw new DOMException('Full', 'QuotaExceededError');
        }
        return put.call(this, value, key);
      };
    }
  });
}

async function waitForStartup(page: Page) {
  await expect(page.locator('#master-password-title, main#main-content').first()).toBeVisible();
}

async function snapshot(page: Page, name: string) {
  return page.evaluate(async dbName => {
    // Existence check avoids creating a target DB as a side effect of testing.
    if (!(await indexedDB.databases()).some(db => db.name === dbName)) return null;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<string | null>>((resolve, reject) => {
        const tx = db.transaction('database', 'readonly');
        const store = tx.objectStore('database');
        const a = store.get('migration-fixture-a');
        const b = store.get('migration-fixture-b');
        tx.oncomplete = () => resolve([a.result ?? null, b.result ?? null]);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, name);
}

test('retries a failed backup on restart and preserves data already copied', async ({ page }) => {
  await seed(page, 'quota');
  await page.goto('/');
  await waitForStartup(page);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('drafter-backup-a'))).toBe('old-a');
  expect(await page.evaluate(() => localStorage.getItem('drafter-backup-b'))).toBeNull();
  expect(await snapshot(page, 'drafter-db')).toEqual(['legacy-a', 'legacy-b']);

  // A user edit in the new install must win over the legacy data on retry.
  await page.evaluate(async () => {
    localStorage.setItem('drafter-backup-a', 'edited-a');
    sessionStorage.removeItem('migration-test-fault');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('drafter-db');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('database', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore('database').put('edited-a', 'migration-fixture-a');
      });
    } finally {
      db.close();
    }
  });

  await page.reload();
  await waitForStartup(page);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
  expect(await page.evaluate(() => localStorage.getItem('drafter-backup-a'))).toBe('edited-a');
  expect(await page.evaluate(() => localStorage.getItem('drafter-backup-b'))).toBe('old-b');
  expect(await snapshot(page, 'drafter-db')).toEqual(['edited-a', 'legacy-b']);
  expect(await snapshot(page, 'qa-helper-db')).toEqual(['legacy-a', 'legacy-b']);
  // No empty legacy vault should have been left behind just by probing for it.
  expect(await page.evaluate(async () =>
    (await indexedDB.databases()).some(db => db.name === 'qa-copilot-keys'),
  )).toBe(false);
});

test('retries an inaccessible legacy IndexedDB on the next startup', async ({ page }) => {
  await seed(page, 'open');
  await page.goto('/');
  await waitForStartup(page);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBeNull();
  await page.evaluate(() => sessionStorage.removeItem('migration-test-fault'));
  await page.reload();
  await waitForStartup(page);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
  expect(await snapshot(page, 'drafter-db')).toEqual(['legacy-a', 'legacy-b']);
  expect(await snapshot(page, 'qa-helper-db')).toEqual(['legacy-a', 'legacy-b']);
});

test('aborts the entire database copy on write failure and retries it on startup', async ({ page }) => {
  await seed(page, 'write');
  await page.goto('/');
  await waitForStartup(page);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBeNull();
  expect(await snapshot(page, 'drafter-db')).toEqual([null, null]);
  expect(await snapshot(page, 'qa-helper-db')).toEqual(['legacy-a', 'legacy-b']);

  await page.evaluate(() => sessionStorage.removeItem('migration-test-fault'));
  await page.reload();
  await waitForStartup(page);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
  expect(await snapshot(page, 'drafter-db')).toEqual(['legacy-a', 'legacy-b']);
});

test('does not combine records from independently initialized legacy and current vaults', async ({ page }) => {
  await seed(page, 'quota');
  await page.evaluate(async () => {
    sessionStorage.removeItem('migration-test-fault');
    for (const [name, key] of [
      ['qa-copilot-keys', 'legacy-vault-record'],
      ['drafter-keys', 'current-vault-record'],
    ]) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name!, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('key-vault');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction('key-vault', 'readwrite');
          tx.objectStore('key-vault').put(key, key!);
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    }
  });

  await page.goto('/');
  await waitForStartup(page);

  const readVault = (name: string) => page.evaluate(async dbName => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<string | null>>((resolve, reject) => {
        const tx = db.transaction('key-vault', 'readonly');
        const store = tx.objectStore('key-vault');
        const old = store.get('legacy-vault-record');
        const current = store.get('current-vault-record');
        tx.oncomplete = () => resolve([old.result ?? null, current.result ?? null]);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, name);

  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
  expect(await readVault('qa-copilot-keys')).toEqual(['legacy-vault-record', null]);
  expect(await readVault('drafter-keys')).toEqual([null, 'current-vault-record']);
});

async function mutateStore(page: Page, name: string, storeName: string,
  operation: { put: Array<[string, string | number[] | { failures: number; lockedUntil: number }]> } | { delete: string[] },
) {
  await page.evaluate(async ({ name, storeName, operation }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        const store = tx.objectStore(storeName);
        if ('put' in operation) {
          for (const [key, value] of operation.put) {
            store.put(Array.isArray(value) ? new Uint8Array(value) : value, key);
          }
        } else for (const key of operation.delete) store.delete(key);
      });
    } finally {
      db.close();
    }
  }, { name, storeName, operation });
}

async function readStoreKeys(page: Page, name: string, storeName: string) {
  return page.evaluate(async ({ name, storeName }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<IDBValidKey[]>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const request = tx.objectStore(storeName).getAllKeys();
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, { name, storeName });
}

test('does not resurrect a cleared database snapshot when another migrated key must retry', async ({ page }) => {
  await seed(page, 'quota');
  // Use an actual SQLite snapshot under the key storage.ts reads, not an
  // arbitrary marker record. This test is about clearing an already migrated
  // snapshot, not translating historical app-state formats.
  const { default: initSqlJs } = await import('sql.js');
  const sql = await initSqlJs();
  const database = new sql.Database();
  let bytes: number[];
  try {
    database.run(`CREATE TABLE projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT,
      memory TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    ); INSERT INTO projects (name) VALUES ('Migrated project to clear');`);
    bytes = Array.from(database.export());
  } finally {
    database.close();
  }
  await mutateStore(page, 'qa-helper-db', 'database', { put: [['drafter-db-v1', bytes]] });
  await page.goto('/');
  await waitForStartup(page);
  await expect(page.getByRole('button', { name: 'Select project Migrated project to clear' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBeNull();
  // IndexedDBStorage.clear() deletes exactly this persisted application key.
  await mutateStore(page, 'drafter-db', 'database', { delete: ['drafter-db-v1'] });
  expect(await readStoreKeys(page, 'drafter-db', 'database')).not.toContain('drafter-db-v1');
  expect(await readStoreKeys(page, 'qa-helper-db', 'database')).toContain('drafter-db-v1');
  // Once copied, the destination checkpoint must allow us to complete even
  // when the old source can no longer be opened.
  await page.evaluate(() => sessionStorage.setItem('migration-test-fault', 'open'));
  await page.reload();
  await waitForStartup(page);
  await expect(page.getByRole('button', { name: 'Create new project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select project Migrated project to clear' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
});

test('does not resurrect a reset vault while retrying another legacy key', async ({ page }) => {
  await seed(page, 'quota');
  const vaultKeys = ['master-salt', 'verify-token', 'unlock-gate'];
  await mutateStore(page, 'qa-copilot-keys', 'key-vault', { put: [
    ['master-salt', new Array(16).fill(1)],
    ['verify-token', 'fixture-token-not-used-for-decryption'],
    ['unlock-gate', { failures: 0, lockedUntil: 0 }],
  ] });
  await page.goto('/');
  await expect(page.locator('#master-password-title')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBeNull();
  expect(await readStoreKeys(page, 'drafter-keys', 'key-vault')).toEqual(expect.arrayContaining(vaultKeys));
  // KeyManager.reset() deletes those three keys; the internal checkpoint must
  // survive the same operation without being interpreted as a vault record.
  await mutateStore(page, 'drafter-keys', 'key-vault', { delete: vaultKeys });
  await page.evaluate(() => sessionStorage.removeItem('migration-test-fault'));
  await page.reload();
  await waitForStartup(page);
  await expect(page.locator('main#main-content')).toBeVisible();
  const keys = await readStoreKeys(page, 'drafter-keys', 'key-vault');
  for (const key of vaultKeys) expect(keys).not.toContain(key);
  expect(await readStoreKeys(page, 'qa-copilot-keys', 'key-vault')).toEqual(expect.arrayContaining(vaultKeys));
  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
});


test('a failed IndexedDB completion checkpoint rolls back the record copy and retries', async ({ page }) => {
  await seed(page, 'checkpoint');
  await page.goto('/');
  await waitForStartup(page);
  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBeNull();
  expect(await snapshot(page, 'drafter-db')).toEqual([null, null]);
  expect(await snapshot(page, 'qa-helper-db')).toEqual(['legacy-a', 'legacy-b']);
  await page.evaluate(() => sessionStorage.removeItem('migration-test-fault'));
  await page.reload();
  await waitForStartup(page);
  expect(await page.evaluate(() => localStorage.getItem('drafter-migrated'))).toBe('true');
  expect(await snapshot(page, 'drafter-db')).toEqual(['legacy-a', 'legacy-b']);
});
