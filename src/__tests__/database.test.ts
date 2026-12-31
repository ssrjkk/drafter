import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseService } from '../lib/database';
import initSqlJs from 'sql.js';
import { parseProjectBackup } from '../lib/projectBackup';
import type { Database } from 'sql.js';

describe('DatabaseService', () => {
  let db: Database;
  let saveDbMock: () => void | Promise<void>;
  let service: DatabaseService;

  beforeEach(async () => {
    const SQL = await initSqlJs();
    db = new SQL.Database();
    
    db.run(`
      CREATE TABLE projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        memory TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      )
    `);
    db.run(`
      CREATE TABLE tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER,
        task_type TEXT,
        context TEXT,
        output TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id)
      )
    `);
    db.run(`
      CREATE TABLE screenshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        task_id INTEGER,
        data TEXT,
        FOREIGN KEY (task_id) REFERENCES tasks(id)
      )
    `);
    db.run(`
      CREATE TABLE conversation_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER,
        role TEXT,
        content TEXT,
        task_type TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id)
      )
    `);
    db.run(`
      CREATE TABLE memory_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER,
        category TEXT,
        key TEXT,
        value TEXT,
        confidence REAL DEFAULT 0.8,
        source_task_id INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id)
      )
    `);

    saveDbMock = vi.fn();
    service = new DatabaseService(db, saveDbMock);
  });

  afterEach(() => {
    db.close();
  });


  it('restores and displays portable history by UTC chronology across valid timestamps', async () => {
    const newer = { ref: 1, task_type: 'test_cases', context: '', output: 'newer', created_at: '2025-11-01T09:30:00-05:00' };
    const native = { ...newer, ref: 2, output: 'native', created_at: '2025-11-01 13:00:00' };
    const older = { ...newer, ref: 3, output: 'older', created_at: '2025-11-01T09:55:00+03:00' };
    const snapshot = parseProjectBackup(JSON.stringify({
      format: 'drafter-project', version: 1, project: { name: 'Timeline' }, memoryEntries: [],
      tasks: [newer, native, older],
    }));
    const id = await service.importProjectSnapshot(snapshot.project, snapshot.entries, snapshot.tasks);
    expect(id).toBeGreaterThan(0);
    expect(service.getTasks(id).map(task => task.output)).toEqual(['newer', 'native', 'older']);
    expect(service.getRecentSessions(id, 2).map(task => task.output)).toEqual(['newer', 'native']);
  });


  it('orders equal instants and previously stored offset dates without changing existing history', async () => {
    const newest = { ref: 1, task_type: 'test_cases', context: '', output: 'first', created_at: '2025-11-01T13:30:00Z' };
    const sameInstant = { ...newest, ref: 2, output: 'second', created_at: '2025-11-01T08:30:00-05:00' };
    const snapshot = parseProjectBackup(JSON.stringify({
      format: 'drafter-project', version: 1, project: { name: 'Timeline' }, memoryEntries: [],
      tasks: [newest, sameInstant],
    }));
    const id = await service.importProjectSnapshot(snapshot.project, snapshot.entries, snapshot.tasks);
    db.run("INSERT INTO tasks (project_id, task_type, context, output, created_at) VALUES (?, ?, ?, ?, ?)",
      [id, 'test_cases', '', 'existing old record', '2025-11-01T23:00:00+12:00']);
    expect(service.getTasks(id).map(task => task.output)).toEqual(['first', 'second', 'existing old record']);
    expect(service.getRecentSessions(id).map(task => task.output)).toEqual(['first', 'second', 'existing old record']);
    expect(service.getTasks(id)[2]?.created_at).toBe('2025-11-01T23:00:00+12:00');
  });

  describe('execTransaction', () => {
    it('should execute all operations in a transaction', async () => {
      await service.execTransaction([
        () => db.run("INSERT INTO projects (name) VALUES (?)", ['Test']),
        () => db.run("INSERT INTO projects (name) VALUES (?)", ['Test 2']),
      ]);
      
      const result = db.exec("SELECT COUNT(*) as count FROM projects");
      expect(result[0]!.values[0]![0]).toBe(2);
      expect(saveDbMock).toHaveBeenCalled();
    });

    it('should rollback on error', async () => {
      const initialCount = db.exec("SELECT COUNT(*) as count FROM projects");
      
      await service.execTransaction([
        () => db.run("INSERT INTO projects (name) VALUES (?)", ['Test']),
        () => { throw new Error('Intentional error'); },
      ]);
      
      const result = db.exec("SELECT COUNT(*) as count FROM projects");
      expect(result[0]!.values[0]![0]).toBe(initialCount[0]!.values[0]![0]);
    });

    it('should return false on error', async () => {
      const result = await service.execTransaction([
        () => db.run("INSERT INTO projects (name) VALUES (?)", ['Test']),
        () => { throw new Error('Intentional error'); },
      ]);
      
      expect(result).toBe(false);
      expect(service.getLastError()).toBe('Intentional error');
    });

    it('should return true on success', async () => {
      const result = await service.execTransaction([
        () => db.run("INSERT INTO projects (name) VALUES (?)", ['Test']),
      ]);
      
      expect(result).toBe(true);
      expect(service.getLastError()).toBeNull();
    });
  });

  describe('searchMemoryEntries', () => {
    it('should escape backslashes in search terms', () => {
      db.run("INSERT INTO projects (name) VALUES ('Test')");
      const result = db.exec("SELECT last_insert_rowid() as id");
      const projectId = result[0]!.values[0]![0] as number;

      db.run("INSERT INTO memory_entries (project_id, category, key, value) VALUES (?, 'test', 'path', 'C:\\Users\\test')", [projectId]);
      db.run("INSERT INTO memory_entries (project_id, category, key, value) VALUES (?, 'test', 'key', 'normal value')", [projectId]);

      const found = service.searchMemoryEntries(projectId, 'C:\\Users');
      expect(found.length).toBe(1);
      expect(found[0]!.value).toBe('C:\\Users\\test');
    });

    it('should escape LIKE wildcards in search terms', () => {
      db.run("INSERT INTO projects (name) VALUES ('Test')");
      const result = db.exec("SELECT last_insert_rowid() as id");
      const projectId = result[0]!.values[0]![0] as number;

      db.run("INSERT INTO memory_entries (project_id, category, key, value) VALUES (?, 'test', 'key', '100% done')", [projectId]);
      db.run("INSERT INTO memory_entries (project_id, category, key, value) VALUES (?, 'test', 'key', '10050 done')", [projectId]);

      const found = service.searchMemoryEntries(projectId, '100%');
      expect(found.length).toBe(1);
      expect(found[0]!.value).toBe('100% done');
    });
  });

  describe('deleteProject', () => {
    it('should delete project and all related data', async () => {
      db.run("INSERT INTO projects (name) VALUES ('Test Project')");
      let result = db.exec("SELECT last_insert_rowid() as id");
      const projectId = result[0]!.values[0]![0] as number;
      
      db.run("INSERT INTO tasks (project_id, task_type) VALUES (?, ?)", [projectId, 'test']);
      result = db.exec("SELECT last_insert_rowid() as id");
      const taskId = result[0]!.values[0]![0] as number;
      
      db.run("INSERT INTO screenshots (task_id) VALUES (?)", [taskId]);
      db.run("INSERT INTO conversation_history (project_id, role, content) VALUES (?, ?, ?)", [projectId, 'user', 'hello']);
      db.run("INSERT INTO memory_entries (project_id, category, key, value) VALUES (?, ?, ?, ?)", [projectId, 'test', 'key', 'value']);
      
      await service.deleteProject(projectId);
      
      let stmt = db.prepare("SELECT COUNT(*) FROM projects WHERE id = ?");
      stmt.bind([projectId]);
      stmt.step();
      expect(stmt.get()[0]!).toBe(0);
      stmt.free();

      stmt = db.prepare("SELECT COUNT(*) FROM tasks WHERE project_id = ?");
      stmt.bind([projectId]);
      stmt.step();
      expect(stmt.get()[0]!).toBe(0);
      stmt.free();

      stmt = db.prepare("SELECT COUNT(*) FROM conversation_history WHERE project_id = ?");
      stmt.bind([projectId]);
      stmt.step();
      expect(stmt.get()[0]!).toBe(0);
      stmt.free();

      stmt = db.prepare("SELECT COUNT(*) FROM memory_entries WHERE project_id = ?");
      stmt.bind([projectId]);
      stmt.step();
      expect(stmt.get()[0]!).toBe(0);
      stmt.free();
    });
  });
  it('clears only this project’s sessions and screenshots without deleting its memory', async () => {
    const project = service.createProject('First');
    const otherProject = service.createProject('Second');
    const task = service.createTask(project, 'test_plan', 'One', 'One');
    service.createTask(otherProject, 'test_plan', 'Two', 'Two');
    service.createMemoryEntry({ project_id: project, category: 'custom', key: 'k', value: 'v', confidence: 0.9, source_task_id: task });
    service.addConversationMessage(project, 'user', 'Test');
    db.run("INSERT INTO screenshots (task_id, data) VALUES (?, ?)", [task, 'image']);
    expect(await service.clearSessionHistory(project)).toBe(true);
    expect(service.getRecentSessions(project)).toEqual([]);
    expect(service.getRecentSessions(otherProject)).toHaveLength(1);
    expect(service.getConversationHistory(project)).toEqual([]);
    expect(service.getMemoryEntries(project)).toEqual([expect.objectContaining({ key: 'k', source_task_id: undefined })]);
    expect(db.exec("SELECT count(*) FROM screenshots")[0]?.values).toEqual([[0]]);
  });

});

describe('strict backup reads', () => {
  it('distinguishes a failed snapshot read from an actually empty database', async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    try {
      db.run('CREATE TABLE projects (id INTEGER, name TEXT, updated_at TEXT)');
      const strict = new DatabaseService(db, () => {}, true);
      expect(strict.getProjects()).toEqual([]);
      db.run("INSERT INTO projects VALUES (1, 'Saved project', '2026-01-01')");
      expect(strict.getProjects()).toHaveLength(1);
      // A damaged/partial database must not overwrite a good backup with empty arrays.
      expect(() => strict.getMemoryEntries(1)).toThrow(/no such table/i);
      expect(() => strict.getTasks(1)).toThrow(/no such table/i);
      db.run('DROP TABLE projects');
      expect(() => strict.getProject(1)).toThrow(/no such table/i);
      // Non-backup read paths retain their historical graceful fallback.
      expect(new DatabaseService(db, () => {}).getProjects()).toEqual([]);
    } finally {
      db.close();
    }
  });
});
