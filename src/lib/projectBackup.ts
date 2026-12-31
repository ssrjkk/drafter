import { SECURITY_CONFIG } from '../config/security';
import type { Project, Task, MemoryEntry, MemoryCategory } from '../types';
import { isMemoryCategory } from './memory';
import { ProjectSchema } from './validation';
import { parseTaskTimestamp } from './taskTimestamp';

export const PROJECT_BACKUP_FORMAT = 'drafter-project';
export const PROJECT_BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
const MAX_ROWS = 50_000;

export type BackupProject = Pick<Project, 'name' | 'description' | 'memory'>;
export type BackupTask = Pick<Task, 'task_type' | 'created_at'> & {
  ref: number;
  context: string;
  output: string;
};
export type BackupMemory = Pick<MemoryEntry, 'category' | 'key' | 'value' | 'confidence'> & { task_ref?: number };

export interface ProjectBackup {
  project: BackupProject;
  entries: BackupMemory[];
  tasks: BackupTask[];
}

export type BackupErrorCode = 'format' | 'version' | 'size' | 'project' | 'memory' | 'history';
export class ProjectBackupError extends Error {
  constructor(readonly code: BackupErrorCode) {
    super('Invalid project backup: ' + code);
  }
}

const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Record<string, unknown> : null;

const assertSize = (data: string) => {
  // UTF-8 takes at least one byte per UTF-16 code unit here. Reject an oversized
  // string before allocating an equally oversized encoding.
  if (data.length > MAX_BACKUP_BYTES || new TextEncoder().encode(data).byteLength > MAX_BACKUP_BYTES) {
    throw new ProjectBackupError('size');
  }
};

export function parseProjectBackup(data: string): ProjectBackup {
  assertSize(data);
  let payload: Record<string, unknown> | null;
  try {
    payload = object(JSON.parse(data));
  } catch {
    throw new ProjectBackupError('format');
  }
  if (!payload) throw new ProjectBackupError('format');
  const legacy = !Object.prototype.hasOwnProperty.call(payload, 'format') && !Object.prototype.hasOwnProperty.call(payload, 'version');
  if (!legacy && payload.format !== PROJECT_BACKUP_FORMAT) throw new ProjectBackupError('format');
  if (!legacy && payload.version !== PROJECT_BACKUP_VERSION) throw new ProjectBackupError('version');
  const row = object(payload.project);
  if (!ProjectSchema.validate(row).success || typeof row?.name !== 'string') throw new ProjectBackupError('project');
  const { name, description, memory } = row;
  if (description != null && (typeof description !== 'string' || description.length > SECURITY_CONFIG.maxInputLength)) {
    throw new ProjectBackupError('project');
  }
  if (memory != null && (typeof memory !== 'string' || memory.length > SECURITY_CONFIG.maxMemoryLength)) {
    throw new ProjectBackupError('project');
  }

  const rawTasks = legacy ? [] : payload.tasks;
  if (!Array.isArray(rawTasks) || rawTasks.length > MAX_ROWS) throw new ProjectBackupError('history');
  const tasks: BackupTask[] = [];
  const refs = new Set<number>();
  for (const raw of rawTasks) {
    const task = object(raw);
    const ref = task?.ref;
    const date = task?.created_at;
    const sqliteUtc = typeof date === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/.test(date);
    const instant = typeof date === 'string' && date.length <= 40
      ? parseTaskTimestamp(date) : NaN;
    if (typeof ref !== 'number' || !Number.isSafeInteger(ref) || ref < 1 || refs.has(ref)
        || typeof date !== 'string' || !Number.isFinite(instant)
        || typeof task?.task_type !== 'string' || !/^[a-z0-9_:-]{1,120}$/i.test(task.task_type)
        || typeof task.context !== 'string' || typeof task.output !== 'string' || !task.output.trim()) {
      throw new ProjectBackupError('history');
    }
    refs.add(ref);
    // Preserve native SQLite UTC timestamps; convert other accepted date
    // representations to an explicit UTC instant for storage and ordering.
    const createdAt = sqliteUtc ? date : new Date(instant).toISOString();
    tasks.push({ ref, task_type: task.task_type, context: task.context, output: task.output, created_at: createdAt });
  }

  const rawEntries = payload.memoryEntries ?? (legacy ? [] : null);
  if (!Array.isArray(rawEntries) || rawEntries.length > MAX_ROWS) throw new ProjectBackupError('memory');
  const entries: BackupMemory[] = [];
  for (const raw of rawEntries) {
    const entry = object(raw);
    if (!entry) throw new ProjectBackupError('memory');
    const { key, value, category, confidence } = entry;
    if (typeof key !== 'string' || key.length > SECURITY_CONFIG.maxInputLength
        || typeof value !== 'string' || !value.trim() || value.length > SECURITY_CONFIG.maxInputLength
        || typeof category !== 'string' || !isMemoryCategory(category)
        || (confidence !== undefined && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1))) {
      throw new ProjectBackupError('memory');
    }
    const taskRef = legacy ? undefined : entry.task_ref;
    if (taskRef !== undefined && (typeof taskRef !== 'number' || !refs.has(taskRef))) throw new ProjectBackupError('memory');
    entries.push({ category: category as MemoryCategory, key, value, confidence: confidence ?? 0.8, ...(taskRef === undefined ? {} : { task_ref: taskRef }) });
  }
  return { project: { name: name.trim(), description: description ?? '', memory: memory ?? '' }, entries, tasks };
}

export function serializeProjectBackup(project: Project, entries: MemoryEntry[], history: Task[]): string {
  if (entries.length > MAX_ROWS || history.length > MAX_ROWS) throw new ProjectBackupError('size');
  const tasks: BackupTask[] = [];
  const refs = new Map<number, number>();
  for (const task of history) {
    if (!task.output?.trim()) continue;
    const ref = tasks.length + 1;
    refs.set(task.id, ref);
    tasks.push({ ref, task_type: task.task_type, context: task.context ?? '', output: task.output, created_at: task.created_at });
  }
  const data = JSON.stringify({
    format: PROJECT_BACKUP_FORMAT,
    version: PROJECT_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    project: { name: project.name, description: project.description ?? '', memory: project.memory ?? '' },
    memoryEntries: entries.map(({ category, key, value, confidence, source_task_id }) => {
      const taskRef = source_task_id === undefined ? undefined : refs.get(source_task_id);
      return { category, key, value, confidence, ...(taskRef === undefined ? {} : { task_ref: taskRef }) };
    }),
    tasks,
  }, null, 2);
  // A file is useful only when this same version can read it.
  parseProjectBackup(data);
  return data;
}
