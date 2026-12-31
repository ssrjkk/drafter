import { describe, expect, it } from 'vitest';
import { parseProjectBackup, serializeProjectBackup } from '../lib/projectBackup';
import { isSqliteUtcTimestamp, parseTaskTimestamp } from '../lib/taskTimestamp';

const envelope = (overrides: Record<string, unknown> = {}) => JSON.stringify({
  format: 'drafter-project', version: 1, project: { name: 'Delivery' }, memoryEntries: [],
  tasks: [], ...overrides,
});
const task = { ref: 4, task_type: 'test_cases', context: 'Строка', output: 'Результат', created_at: '2025-11-01 10:00:00' };

describe('versioned portable backups', () => {
  it('refuses unknown versions, malformed task records, and dangling references', () => {
    expect(() => parseProjectBackup(envelope({ version: 2 }))).toThrow('version');
    expect(() => parseProjectBackup(envelope({ tasks: [task, task] }))).toThrow('history');
    expect(() => parseProjectBackup(envelope({ tasks: [{ ...task, output: null }] }))).toThrow('history');
    expect(() => parseProjectBackup(envelope({
      tasks: [task],
      memoryEntries: [{ key: 'constraint', value: 'details', category: 'custom', task_ref: 5 }],
    }))).toThrow('memory');
  });

  it('whitelists fields, preserves history and remaps references within the file', () => {
    const project = { id: 70, name: 'Delivery', memory: 'Hours', created_at: '', updated_at: '', privateConnection: 'setup' };
    const entries = [{ id: 8, project_id: 70, category: 'custom' as const, key: 'scope', value: 'city', confidence: 0.7, source_task_id: 90, created_at: '', updated_at: '' }];
    const output = serializeProjectBackup(project, entries, [{ ...task, id: 90, project_id: 70 }]);
    const decoded = JSON.parse(output);
    expect(decoded.project).toEqual({ name: 'Delivery', description: '', memory: 'Hours' });
    expect(decoded.tasks[0]).toEqual({ ...task, ref: 1 });
    expect(decoded.memoryEntries[0]).toEqual({ category: 'custom', key: 'scope', value: 'city', confidence: 0.7, task_ref: 1 });
    expect(parseProjectBackup(output).tasks[0]?.output).toBe('Результат');
  });


  it('keeps native UTC dates and normalizes offset dates while rejecting unreadable dates', () => {
    for (const [created_at, expected] of [
      ['2025-11-01 10:00:00', '2025-11-01 10:00:00'],
      ['2025-11-01 10:00:00.123', '2025-11-01 10:00:00.123'],
      ['2025-11-01T10:00:00', '2025-11-01T10:00:00.000Z'],
      ['2025-11-01T10:00:00.123', '2025-11-01T10:00:00.123Z'],
      ['2025-11-01T10:00:00.123456', '2025-11-01T10:00:00.123Z'],
      ['2025-11-01T10:00', '2025-11-01T10:00:00.000Z'],
      ['2025-11-01T12:30:45.456+02:00', '2025-11-01T10:30:45.456Z'],
      ['2025-11-01T08:00:00-02:00', '2025-11-01T10:00:00.000Z'],
    ]) {
      expect(parseProjectBackup(envelope({ tasks: [{ ...task, created_at }] })).tasks[0]?.created_at).toBe(expected);
    }
    expect(isSqliteUtcTimestamp('2025-11-01 10:00:00.1')).toBe(true);
    expect(isSqliteUtcTimestamp('2025-11-01 10:00:00.123')).toBe(true);
    expect(isSqliteUtcTimestamp('2025-11-01 10:00:00.123456')).toBe(false);
    expect(isSqliteUtcTimestamp('2025-11-01T10:00:00')).toBe(false);
    expect(isSqliteUtcTimestamp('2025-11-01 10:00')).toBe(false);
    expect(isSqliteUtcTimestamp('2025-11-01 10:00:00.12oops')).toBe(false);
    expect(parseTaskTimestamp('2025-11-01 10:00:00.12oops')).toBeNaN();
    expect(parseTaskTimestamp('2025-11-01T10:00:00.')).toBeNaN();
    expect(parseTaskTimestamp('2025-11-01 10:00:00')).toBe(Date.parse('2025-11-01T10:00:00Z'));
    expect(parseTaskTimestamp('2025-11-01T10:00:00.123')).toBe(Date.parse('2025-11-01T10:00:00.123Z'));
    expect(() => parseProjectBackup(envelope({ tasks: [{ ...task, created_at: 'not-a-date' }] }))).toThrow('history');
  });

  it('retains compatibility with unversioned project copies', () => {
    const parsed = parseProjectBackup(JSON.stringify({
      project: { name: 'Old project' },
      memoryEntries: [{ category: 'custom', key: 'key', value: 'value', source_task_id: 70 }],
    }));
    expect(parsed.entries[0]).toEqual({ category: 'custom', key: 'key', value: 'value', confidence: 0.8 });
    expect(parsed.tasks).toEqual([]);
  });
});
