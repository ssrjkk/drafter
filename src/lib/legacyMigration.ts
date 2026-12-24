/**
 * One-time migration of persisted state from the pre-rename ("QA Copilot") keys.
 *
 * The project was renamed to Drafter, which changed every storage identifier.
 * Keep the old storage intact while copying its records to the new names.
 * This does not transform the persisted snapshot or encryption formats.
 *
 * The migration is strictly additive and never destructive:
 * - it only writes a target value when the target does not exist yet
 * - it never leaves a database behind just to check if the old name exists
 * - when the target database has to be created, it is created with its object
 *   store, because opening a database at its current version does NOT fire
 *   `onupgradeneeded` and would otherwise leave a store-less database behind
 * - partial failures do not set the completion flag, and can retry on startup
 * - completed copies are checkpointed, so retries do not resurrect deletions
 * - it is best-effort and storage errors never break app startup
 *
 * @module legacyMigration
 * @author ssrjkk
 */

import { ErrorCode, LEGACY_STORAGE_KEYS, STORAGE_KEYS } from './constants';
import { ErrorService } from './errorService';

interface LegacyDatabase {
  legacy: string;
  current: string;
  store: string;
}

// A request queued behind somebody else's blocked version change might never
// emit its own 'blocked' event. Bound startup waiting in that case as well.
const DATABASE_OPEN_TIMEOUT_MS = 5_000;

// Separate from the application/backup prefixes; records completed keys, not
// their contents. The pending and done values are the same size, so a normal
// quota limit cannot require extra space to settle a completed copy.
const LOCAL_CHECKPOINT_PREFIX = 'drafter-legacy-copy-v1:';
const CHECKPOINT_PENDING = 'p';
const CHECKPOINT_DONE = 'd';
// The app reads/writes string keys only. This reserved array key persists when
// the snapshot is cleared or the vault deletes its salt/token/gate records.
// It belongs to the destination store and commits atomically with the copy.
const DATABASE_CHECKPOINT_KEY: IDBValidKey = ['drafter-legacy-copy', 1];

const LEGACY_DATABASES: LegacyDatabase[] = [
  { legacy: 'qa-helper-db', current: 'drafter-db', store: 'database' },
  { legacy: 'qa-copilot-keys', current: 'drafter-keys', store: 'key-vault' },
];

interface LocalStorageMigration {
  migrated: number;
  complete: boolean;
}

/** Copy each missing value independently, remembering any failed operation. */
function copyLocalStorageKeys(): LocalStorageMigration {
  const result = { migrated: 0, complete: true };
  const copy = (legacyKey: string, currentKey: string) => {
    const checkpoint = LOCAL_CHECKPOINT_PREFIX + currentKey;
    let inserted: string | undefined;
    try {
      if (localStorage.getItem(checkpoint) === CHECKPOINT_DONE) return;
      const legacyValue = localStorage.getItem(legacyKey);
      if (legacyValue === null) return;
      const currentValue = localStorage.getItem(currentKey);
      if (currentValue !== null) {
        // A current value has taken precedence; an intentional deletion later
        // is not an invitation to copy the legacy value again. If storage
        // cannot record even this metadata, leave migration incomplete. Web
        // Storage cannot durably distinguish a future deletion from a
        // never-copied value without a writable checkpoint.
        localStorage.setItem(checkpoint, CHECKPOINT_DONE);
        return;
      }
      // Reserve durable checkpoint capacity before adding a potentially large
      // backup or key. A failed data write leaves this operation pending.
      localStorage.setItem(checkpoint, CHECKPOINT_PENDING);
      // A second tab may have set the target while we reserved the checkpoint.
      if (localStorage.getItem(currentKey) !== null) {
        localStorage.setItem(checkpoint, CHECKPOINT_DONE);
        return;
      }
      localStorage.setItem(currentKey, legacyValue);
      inserted = legacyValue;
      localStorage.setItem(checkpoint, CHECKPOINT_DONE);
      result.migrated += 1;
    } catch {
      result.complete = false;
      if (inserted !== undefined) {
        // Web Storage has no transaction across two keys. If the checkpoint
        // write itself fails, undo only this uncommitted copy where possible,
        // so an ordinary retry cannot subsequently resurrect a user deletion.
        // A storage implementation that also refuses rollback cannot provide
        // atomicity; keep the source and pending checkpoint for recovery.
        try {
          if (localStorage.getItem(currentKey) === inserted) localStorage.removeItem(currentKey);
        } catch (err) {
          ErrorService.reportAsync(ErrorCode.STORAGE_LOAD, err, {
            operation: 'legacyMigrationCheckpointRollback',
          });
        }
      }
    }
  };

  for (const [name, legacyKey] of Object.entries(LEGACY_STORAGE_KEYS)) {
    if (legacyKey) copy(legacyKey, STORAGE_KEYS[name as keyof typeof STORAGE_KEYS]);
  }

  // Snapshot the key list before copying: inserting keys while enumerating
  // Storage can reorder it and skip original backups.
  const legacyPrefix = LEGACY_STORAGE_KEYS.backupPrefix;
  if (legacyPrefix) {
    const keys: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key?.startsWith(legacyPrefix)) keys.push(key);
      }
    } catch {
      result.complete = false;
    }
    for (const key of keys) {
      copy(key, STORAGE_KEYS.backupPrefix + key.slice(legacyPrefix.length));
    }
  }

  return result;
}

/** Copy every legacy localStorage value that has no counterpart yet. */
export function migrateLocalStorageKeys(): number {
  return copyLocalStorageKeys().migrated;
}

/**
 * Open an existing database, or create the destination with its object store.
 * For a missing legacy database, abort the initial creation transaction
 * instead of creating and then deleting a database (which could race another
 * tab). Only that expected abort means "not found"; real failures must retry.
 */
function openDatabase(name: string, createStore?: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let absent = false;
    let abandoned = false;
    const abandon = (error: Error) => {
      abandoned = true;
      clearTimeout(deadline);
      reject(error);
    };
    const deadline = setTimeout(() => abandon(new Error('IndexedDB open timed out')), DATABASE_OPEN_TIMEOUT_MS);

    request.onupgradeneeded = () => {
      if (abandoned || !createStore) {
        absent = !abandoned;
        request.transaction!.abort();
        return;
      }
      const db = request.result;
      if (!db.objectStoreNames.contains(createStore)) db.createObjectStore(createStore);
    };

    request.onsuccess = () => {
      clearTimeout(deadline);
      // An abandoned request is not cancelled by rejecting its promise.
      // Close any connection it opens later so it cannot leak across retries.
      if (abandoned) {
        request.result.close();
        return;
      }
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(deadline);
      if (absent && request.error?.name === 'AbortError') resolve(null);
      else reject(request.error ?? new Error('IndexedDB open failed'));
    };
    request.onblocked = () => abandon(new Error('IndexedDB open blocked by another connection'));
  });
}

function readAll(db: IDBDatabase, store: string): Promise<Array<[IDBValidKey, unknown]>> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).openCursor();
    const entries: Array<[IDBValidKey, unknown]> = [];
    tx.oncomplete = () => resolve(entries);
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB read aborted'));
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        entries.push([cursor.key, cursor.value]);
        cursor.continue();
      }
    };
  });
}

/**
 * Never overwrite a destination record, even if a previous startup already
 * initialized the new database. Check and copy in one read/write transaction
 * so another tab cannot populate a key between the check and the write.
 * The vault is one logical unit: mixing two independently initialized vaults
 * would corrupt their key/salt relationship, so copy it only when empty.
 */
function copyEntries(
  db: IDBDatabase,
  store: string,
  entries: Array<[IDBValidKey, unknown]>,
  wholeStore: boolean,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const objectStore = tx.objectStore(store);
    let failure: unknown;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('IndexedDB write aborted'));
    const guard = (operation: () => void) => {
      try {
        operation();
      } catch (err) {
        failure = err;
        tx.abort();
      }
    };

    const checkpoint = objectStore.getKey(DATABASE_CHECKPOINT_KEY);
    checkpoint.onsuccess = () => guard(() => {
      if (checkpoint.result !== undefined) return;
      if (wholeStore) {
        const count = objectStore.count();
        count.onsuccess = () => guard(() => {
          if (count.result === 0) {
            for (const [key, value] of entries) objectStore.put(value, key);
          }
          objectStore.put(true, DATABASE_CHECKPOINT_KEY);
        });
      } else {
        for (const [key, value] of entries) {
          const exists = objectStore.getKey(key);
          exists.onsuccess = () => guard(() => {
            if (exists.result === undefined) objectStore.put(value, key);
          });
        }
        // A transaction abort rolls back both the records and this marker.
        // Once the marker commits, a later deletion stays deleted even if an
        // unrelated database/key kept the global migration flag unset.
        objectStore.put(true, DATABASE_CHECKPOINT_KEY);
      }
    });
  });
}

/** A completed destination need not reopen an inaccessible legacy source. */
async function hasDatabaseCheckpoint(name: string, store: string): Promise<boolean> {
  // Omitting createStore aborts the first creation of any missing destination,
  // so checking progress does not create a new database or object store.
  const db = await openDatabase(name);
  if (!db) return false;
  try {
    if (!db.objectStoreNames.contains(store)) return false;
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly');
      const request = tx.objectStore(store).getKey(DATABASE_CHECKPOINT_KEY);
      tx.oncomplete = () => resolve(request.result !== undefined);
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB checkpoint read aborted'));
    });
  } finally {
    db.close();
  }
}

/** Copy a legacy IndexedDB database into its renamed counterpart. */
async function migrateDatabase({ legacy, current, store }: LegacyDatabase): Promise<void> {
  if (await hasDatabaseCheckpoint(current, store)) return;
  const legacyDb = await openDatabase(legacy);
  if (!legacyDb) return;

  try {
    if (!legacyDb.objectStoreNames.contains(store)) return;

    const entries = await readAll(legacyDb, store);
    if (entries.length === 0) return;

    const currentDb = await openDatabase(current, store);
    if (!currentDb) throw new Error('IndexedDB destination unavailable');

    try {
      if (!currentDb.objectStoreNames.contains(store)) {
        throw new Error('IndexedDB destination is missing its object store');
      }
      await copyEntries(currentDb, store, entries, store === 'key-vault');
    } finally {
      currentDb.close();
    }
  } finally {
    legacyDb.close();
  }
}

/**
 * Migrate renamed localStorage keys and IndexedDB databases.
 * A failure leaves the flag unset but preserves successful checkpoints; later
 * attempts skip completed operations, even when the user has deleted their
 * target records. A same-key conflict keeps the current value and untouched
 * legacy source for recovery, not an implicit overwrite.
 */
export async function migrateLegacyStorage(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if (localStorage.getItem(STORAGE_KEYS.migrated) === 'true') return;

    let complete = copyLocalStorageKeys().complete;
    if (!complete) {
      ErrorService.report(ErrorCode.STORAGE_LOAD, 'Some legacy storage keys could not be copied', {
        operation: 'legacyMigration',
      });
    }

    // Without IndexedDB support there is no database API to migrate.
    if (typeof indexedDB !== 'undefined') {
      for (const database of LEGACY_DATABASES) {
        try {
          await migrateDatabase(database);
        } catch (err) {
          complete = false;
          ErrorService.reportAsync(ErrorCode.STORAGE_LOAD, err, { operation: 'legacyMigration' });
        }
      }
    }

    if (complete) localStorage.setItem(STORAGE_KEYS.migrated, 'true');
  } catch (err) {
    ErrorService.reportAsync(ErrorCode.STORAGE_LOAD, err, { operation: 'legacyMigration' });
  }
}
