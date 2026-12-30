/**
 * Database initialization and CRUD hook with migrations
 * @module useDatabase
 * @author ssrjkk
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import type { Database, SqlJsStatic } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { DatabaseService } from '../lib/database';
import { createStorageProvider, sameSnapshot, type StorageProvider } from '../lib/storage';
import { runMigrations, getSchemaVersion, LATEST_SCHEMA_VERSION } from '../lib/migrations';
import { arrayBufferToBase64, base64ToArrayBuffer } from '../lib/base64';
import { ErrorService } from '../lib/errorService';
import { ErrorCode, STORAGE_KEYS } from '../lib/constants';
import type { Project } from '../types';
import type { BackupMemory, BackupTask } from '../lib/projectBackup';
import type { MemoryEntry } from '../types/memory';

/**
 * Snapshot taken *before* migrations run, so a schema upgrade that goes wrong
 * is always recoverable. It lives in the same localStorage the previous
 * (write-only) unload dump used, so it is short-lived rather than a permanent
 * plaintext duplicate of the whole database.
 */
function writeRecoverySnapshot(data: Uint8Array): void {
  try {
    localStorage.setItem(STORAGE_KEYS.dbUnsaved, arrayBufferToBase64(data));
  } catch {
    // Quota exceeded or storage unavailable — migrations are still attempted.
  }
}

function tryLoadRecoverySnapshot(): Uint8Array | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.dbUnsaved);
    if (!raw) return null;
    const bytes = new Uint8Array(base64ToArrayBuffer(raw));
    return bytes.byteLength > 0 ? bytes : null;
  } catch {
    return null;
  }
}

function clearRecoverySnapshot(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.dbUnsaved);
  } catch { /* storage unavailable */ }
}

const DB_UPDATES = 'drafter-database-updates';
const MAX_WRITE_ATTEMPTS = 12;

interface DatabaseRuntime {
  sql: SqlJsStatic;
  storage: StorageProvider;
}

export function useDatabase() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isDbReady, setIsDbReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [dbVersion, setDbVersion] = useState(0);
  const [externalRevision, setExternalRevision] = useState(0);
  const databaseRef = useRef<Database | null>(null);
  const snapshotRef = useRef<Uint8Array | null>(null);
  const runtimeRef = useRef<DatabaseRuntime | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const queueRef = useRef<Promise<void>>(Promise.resolve());

  const enqueue = useCallback(<T,>(operation: () => Promise<T>): Promise<T> => {
    const result = queueRef.current.then(operation);
    queueRef.current = result.then(() => {}, () => {});
    return result;
  }, []);

  const adopt = useCallback((database: Database, snapshot: Uint8Array) => {
    databaseRef.current?.close();
    databaseRef.current = database;
    snapshotRef.current = snapshot;
    setProjects(new DatabaseService(database, () => {}).getProjects());
  }, []);

  useEffect(() => {
    let mounted = true;
    let channel: BroadcastChannel | null = null;

    const refresh = () => {
      void enqueue(async () => {
        const runtime = runtimeRef.current;
        if (!mounted || !runtime) return;
        const saved = await runtime.storage.load(true);
        if (!mounted || !saved || sameSnapshot(saved, snapshotRef.current)) return;
        adopt(new runtime.sql.Database(saved), saved);
        setExternalRevision(revision => revision + 1);
      }).catch(err => ErrorService.reportAsync(ErrorCode.STORAGE_LOAD, err));
    };

    const init = async () => {
      try {
        const sql = await initSqlJs({ locateFile: () => sqlWasmUrl });
        const storage = await createStorageProvider();
        for (let attempt = 0; mounted && attempt < MAX_WRITE_ATTEMPTS; attempt++) {
          const original = await storage.load(true);
          let restored = false;
          let database: Database;
          try {
            database = new sql.Database(original ?? undefined);
            // Opening an existing sqlite file can succeed before its first read.
            database.exec('PRAGMA schema_version');
          } catch (err) {
            const recovery = tryLoadRecoverySnapshot();
            if (!recovery) throw err;
            database = new sql.Database(recovery);
            restored = true;
          }
          let adopted = false;
          try {
            const needsMigration = getSchemaVersion(database) < LATEST_SCHEMA_VERSION;
            if (original && !restored && needsMigration) writeRecoverySnapshot(original);
            const migration = runMigrations(database);
            if (migration.error) throw new Error(`Database migration failed: ${migration.error}`);
            const changed = !original || restored || migration.applied > 0;
            const snapshot = changed ? database.export() : original;
            if (changed && !(await storage.saveIfUnchanged(snapshot, original))) continue;
            if (changed) clearRecoverySnapshot();
            if (!mounted) return;

            runtimeRef.current = { sql, storage };
            adopt(database, snapshot);
            adopted = true;
            setDbVersion(migration.currentVersion);
            setIsDbReady(true);
            if (restored) setWriteError('Database recovered from the last available snapshot.');
            try {
              channel = new BroadcastChannel(DB_UPDATES);
              channel.onmessage = refresh;
              channelRef.current = channel;
              if (changed) channel.postMessage('committed');
            } catch { /* Focus refresh remains available without BroadcastChannel. */ }
            window.addEventListener('focus', refresh);
            return;
          } finally {
            if (!adopted) database.close();
          }
        }
        if (mounted) throw new Error('Database is busy in another tab; try again.');
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Unknown database error');
        ErrorService.reportAsync(ErrorCode.DB_INIT, err);
      }
    };
    void init();
    return () => {
      mounted = false;
      window.removeEventListener('focus', refresh);
      channel?.close();
      channelRef.current = null;
      runtimeRef.current = null;
      databaseRef.current?.close();
      databaseRef.current = null;
      snapshotRef.current = null;
    };
  }, [adopt, enqueue]);

  const mutate = useCallback(<T,>(
    operation: (service: DatabaseService) => T | Promise<T>,
    succeeded: (result: T) => boolean,
    fallback: T,
  ): Promise<T> => {
    setPending(n => n + 1);
    return enqueue(async () => {
      const runtime = runtimeRef.current;
      if (!runtime) return fallback;
      try {
        for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
          const last = await runtime.storage.load(true);
          if (!last) throw new Error('The stored database is unavailable');
          const candidate = new runtime.sql.Database(last);
          let adopted = false;
          try {
            const service = new DatabaseService(candidate, () => {});
            const result = await operation(service);
            if (!succeeded(result)) throw new Error(service.getLastError() ?? 'The database operation could not be completed');
            const next = candidate.export();
            // The IDB read and conditional write share one transaction. If a
            // tab committed first, replay this operation on its latest data.
            if (!(await runtime.storage.saveIfUnchanged(next, last))) continue;
            if (runtimeRef.current === runtime) {
              adopt(candidate, next);
              adopted = true;
              setWriteError(null);
              channelRef.current?.postMessage('committed');
            }
            return result;
          } finally {
            if (!adopted) candidate.close();
          }
        }
        throw new Error('The database is busy in another tab; retry the change.');
      } catch (err) {
        if (runtimeRef.current === runtime) {
          setWriteError(err instanceof Error ? err.message : 'Failed to save database');
        }
        ErrorService.reportAsync(ErrorCode.DB_SAVE, err);
        return fallback;
      }
    }).finally(() => setPending(n => n - 1));
  }, [adopt, enqueue]);

  const read = useCallback(() => databaseRef.current ? new DatabaseService(databaseRef.current, () => {}) : null, []);
  const createProject = useCallback((name: string) =>
    mutate(s => s.createProject(name), id => id > 0, -1), [mutate]);
  const deleteProject = useCallback((id: number) =>
    mutate(s => s.deleteProject(id), Boolean, false), [mutate]);
  const updateProjectMemory = useCallback((id: number, memory: string) =>
    mutate(s => s.updateProjectMemory(id, memory), Boolean, false), [mutate]);
  const getProject = useCallback((id: number) => read()?.getProject(id), [read]);
  const createTask = useCallback(async (data: { projectId: number; taskType: string; context: string; output: string }) =>
    (await mutate(s => s.getProject(data.projectId)
      ? s.createTask(data.projectId, data.taskType, data.context, data.output) : -1, id => id > 0, -1)) > 0, [mutate]);
  const getRecentSessions = useCallback((id: number, limit: number) => read()?.getRecentSessions(id, limit) ?? [], [read]);
  const clearSessionHistory = useCallback((id: number) =>
    mutate(s => s.clearSessionHistory(id), Boolean, false), [mutate]);
  const getMemoryEntries = useCallback((id: number) => read()?.getMemoryEntries(id) ?? [], [read]);
  const getSyncSnapshot = useCallback(() => enqueue(async () => {
    const runtime = runtimeRef.current;
    if (!runtime) throw new Error('Database not ready');
    const data = await runtime.storage.load(true);
    if (!data) throw new Error('The stored database is unavailable');
    const latest = new runtime.sql.Database(data);
    try {
      const service = new DatabaseService(latest, () => {}, true);
      const all = service.getProjects();
      return { projects: all, memoryEntries: all.flatMap(project => service.getMemoryEntries(project.id)) };
    } finally { latest.close(); }
  }), [enqueue]);
  const getProjectBackup = useCallback((projectId: number) => enqueue(async () => {
    const runtime = runtimeRef.current;
    if (!runtime) throw new Error('Database not ready');
    const data = await runtime.storage.load(true);
    if (!data) throw new Error('The stored database is unavailable');
    const latest = new runtime.sql.Database(data);
    try {
      const service = new DatabaseService(latest, () => {}, true);
      const project = service.getProject(projectId);
      return project ? { project, entries: service.getMemoryEntries(projectId), history: service.getTasks(projectId) } : null;
    } finally { latest.close(); }
  }), [enqueue]);
  const createMemoryEntry = useCallback((entry: Omit<MemoryEntry, 'id' | 'created_at' | 'updated_at'>) =>
    mutate(s => s.getProject(entry.project_id) ? s.createMemoryEntry(entry) : -1, id => id > 0, -1), [mutate]);
  const updateMemoryEntry = useCallback((id: number, updates: Partial<MemoryEntry>) =>
    mutate(s => s.updateMemoryEntry(id, updates), Boolean, false), [mutate]);
  const deleteMemoryEntry = useCallback((id: number) =>
    mutate(s => s.deleteMemoryEntry(id), Boolean, false), [mutate]);
  const importProjectSnapshot = useCallback((
    project: Pick<Project, 'name' | 'description' | 'memory'>,
    entries: BackupMemory[],
    tasks: BackupTask[] = [],
  ) => mutate(s => s.importProjectSnapshot(project, entries, tasks), id => id > 0, -1), [mutate]);

  return {
    projects, isDbReady, error, writeError, saving: pending > 0, dbVersion, externalRevision,
    createProject, deleteProject, updateProjectMemory, getProject, createTask, getRecentSessions,
    clearSessionHistory, getMemoryEntries, getSyncSnapshot, getProjectBackup, createMemoryEntry, updateMemoryEntry,
    deleteMemoryEntry, importProjectSnapshot,
  };
}
