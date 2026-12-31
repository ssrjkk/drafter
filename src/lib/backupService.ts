/**
 * Auto-backup service with versioning and conflict resolution
 * @module backupService
 * @author ssrjkk
 */

import { STORAGE_KEYS, ErrorCode } from './constants';
import { ErrorService } from './errorService';
import type { Project } from '../types';
import type { MemoryEntry } from '../types/memory';

const BACKUP_VERSION = 1;
const MAX_BACKUPS = 5;
const AUTO_BACKUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

interface BackupMeta {
  version: number;
  timestamp: string;
  checksum: string;
  projectsCount: number;
  memoryCount: number;
}

interface BackupData {
  meta: BackupMeta;
  projects: Project[];
  memoryEntries: MemoryEntry[];
}

function computeChecksum(data: string): string {
  let hash = 0;
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function isBackupMeta(value: unknown): value is BackupMeta {
  if (!value || typeof value !== 'object') return false;
  const meta = value as Partial<BackupMeta>;
  const count = (n: unknown): n is number =>
    typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
  return meta.version === BACKUP_VERSION
    && typeof meta.timestamp === 'string' && Number.isFinite(Date.parse(meta.timestamp))
    && typeof meta.checksum === 'string'
    && count(meta.projectsCount) && count(meta.memoryCount);
}

function loadBackupIndex(strict = false): BackupMeta[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.backupIndex);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every(isBackupMeta)) {
        // Retention deletes payloads by timestamp. A duplicate index key
        // could otherwise evict the payload of a backup that is still listed.
        if (new Set(parsed.map(meta => meta.timestamp)).size === parsed.length) return parsed;
      }
      throw new Error('Invalid backup index');
    }
  } catch (err) {
    if (strict) throw err;
    if (import.meta.env.DEV) console.warn('[backupService] Failed to load backup index');
  }
  return [];
}

function saveBackupIndex(index: readonly unknown[]): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(STORAGE_KEYS.backupIndex, JSON.stringify(index));
    return true;
  } catch {
    if (import.meta.env.DEV) console.warn('[backupService] Failed to save backup index');
    return false;
  }
}

function loadBackupData(timestamp: string): BackupData | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const saved = localStorage.getItem(`${STORAGE_KEYS.backupPrefix}${timestamp}`);
    if (saved !== null) {
      const data: unknown = JSON.parse(saved);
      if (!data || typeof data !== 'object') return null;
      const record = data as Partial<BackupData>;
      if (!isBackupMeta(record.meta) || record.meta.timestamp !== timestamp
          || !Array.isArray(record.projects) || !Array.isArray(record.memoryEntries)
          || record.projects.length !== record.meta.projectsCount
          || record.memoryEntries.length !== record.meta.memoryCount) return null;
      return { meta: record.meta, projects: record.projects, memoryEntries: record.memoryEntries };
    }
  } catch {
    if (import.meta.env.DEV) console.warn('[backupService] Failed to load backup data');
  }
  return null;
}

function saveBackupData(data: BackupData): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(
      `${STORAGE_KEYS.backupPrefix}${data.meta.timestamp}`,
      JSON.stringify(data),
    );
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      ErrorService.report(ErrorCode.STORAGE_SAVE, 'Backup quota exceeded', { operation: 'saveBackupData' }, false);
    }
    return false;
  }
}

function deleteBackupData(timestamp: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(`${STORAGE_KEYS.backupPrefix}${timestamp}`);
  } catch {
    // Ignore cleanup errors
  }
}

let autoBackupTimer: ReturnType<typeof setInterval> | null = null;
let lastKnownSnapshot = JSON.stringify({ projects: [], memoryEntries: [] });

export const BackupService = {
  createBackup(projects: Project[], memoryEntries: MemoryEntry[]): BackupMeta | null {
    let index: BackupMeta[];
    try {
      index = loadBackupIndex(true);
    } catch {
      return null;
    }
    // Reserve an unused key even for two backups in the same millisecond.
    const timestamps = new Set(index.map(item => item.timestamp));
    let time = Date.now();
    while (timestamps.has(new Date(time).toISOString())) time++;
    const dataStr = JSON.stringify({ projects, memoryEntries });
    const checksum = computeChecksum(dataStr);

    const meta: BackupMeta = {
      version: BACKUP_VERSION,
      timestamp: new Date(time).toISOString(),
      checksum,
      projectsCount: projects.length,
      memoryCount: memoryEntries.length,
    };

    const backupData: BackupData = { meta, projects, memoryEntries };

    if (!saveBackupData(backupData)) return null;

    index.unshift(meta);
    const removed = index.splice(MAX_BACKUPS);
    if (!saveBackupIndex(index)) {
      deleteBackupData(meta.timestamp);
      return null;
    }
    // Only evict old data after the replacement index commits.
    for (const old of removed) deleteBackupData(old.timestamp);
    return meta;
  },

  listBackups(): BackupMeta[] {
    return loadBackupIndex();
  },

  restoreBackup(timestamp: string): { projects: Project[]; memoryEntries: MemoryEntry[] } | null {
    const data = loadBackupData(timestamp);
    if (!data) return null;

    const expectedChecksum = computeChecksum(JSON.stringify({
      projects: data.projects,
      memoryEntries: data.memoryEntries,
    }));

    if (expectedChecksum !== data.meta.checksum) {
      ErrorService.report(ErrorCode.STORAGE_LOAD, 'Backup checksum mismatch — data may be corrupted', {
        timestamp,
        expected: data.meta.checksum,
        actual: expectedChecksum,
      }, false);
      return null;
    }

    return {
      projects: data.projects,
      memoryEntries: data.memoryEntries,
    };
  },

  deleteBackup(timestamp: string): void {
    try {
      // Old migrated indexes can contain just a timestamp. Explicit deletion
      // needs the storage keys, not the full metadata required for restore/rotation.
      // Never remove the index itself through the shared backup prefix.
      if (STORAGE_KEYS.backupPrefix + timestamp === STORAGE_KEYS.backupIndex) return;
      const saved = localStorage.getItem(STORAGE_KEYS.backupIndex);
      const rows: unknown = saved === null ? [] : JSON.parse(saved);
      if (!Array.isArray(rows)) return;
      const hasKey = (row: unknown): row is { timestamp: string } =>
        typeof row === 'object' && row !== null && 'timestamp' in row && typeof row.timestamp === 'string';
      if (!rows.every(hasKey)) return;
      const retained = rows.filter(row => row.timestamp !== timestamp);
      if (retained.length === rows.length || saveBackupIndex(retained)) deleteBackupData(timestamp);
    } catch {
      // Do not delete data that is still referenced by an unreadable index.
    }
  },

  hasConflicts(incoming: BackupMeta): { hasConflict: boolean; newerBackup?: BackupMeta } {
    const index = loadBackupIndex();
    const latest = index[0];
    if (!latest) return { hasConflict: false };
    if (new Date(incoming.timestamp) <= new Date(latest.timestamp)) {
      return { hasConflict: true, newerBackup: latest };
    }
    return { hasConflict: false };
  },

  resolveConflict(local: Project[], localMemory: MemoryEntry[], remote: Project[], _remoteMemory: MemoryEntry[]): { projects: Project[]; memoryEntries: MemoryEntry[] } {
    const projectMap = new Map<number, Project>();
    for (const p of local) projectMap.set(p.id, p);
    for (const p of remote) {
      const existing = projectMap.get(p.id);
      if (!existing || new Date(p.updated_at) > new Date(existing.updated_at)) {
        projectMap.set(p.id, p);
      }
    }

    const entryMap = new Map<string, MemoryEntry>();
    for (const e of localMemory) entryMap.set(String(e.id), e);
    for (const e of _remoteMemory) {
      const existing = entryMap.get(String(e.id));
      if (!existing || new Date(e.updated_at) > new Date(existing.updated_at)) {
        entryMap.set(String(e.id), e);
      }
    }

    return {
      projects: Array.from(projectMap.values()),
      memoryEntries: Array.from(entryMap.values()),
    };
  },

  startAutoBackup(getData: () => { projects: Project[]; memoryEntries: MemoryEntry[] }): void {
    this.stopAutoBackup();
    autoBackupTimer = setInterval(() => {
      try {
        const { projects, memoryEntries } = getData();
        // Hold the committed value, not a reference to mutable caller state.
        const snapshot = JSON.stringify({ projects, memoryEntries });
        if (snapshot !== lastKnownSnapshot && this.createBackup(projects, memoryEntries)) {
          lastKnownSnapshot = snapshot;
        }
      } catch {
        if (import.meta.env.DEV) console.warn('[backupService] Auto-backup failed');
      }
    }, AUTO_BACKUP_INTERVAL_MS);
  },

  stopAutoBackup(): void {
    if (autoBackupTimer !== null) {
      clearInterval(autoBackupTimer);
      autoBackupTimer = null;
    }
  },
};
