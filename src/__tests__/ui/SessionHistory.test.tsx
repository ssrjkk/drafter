import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import initSqlJs from 'sql.js';
import { DatabaseService } from '../../lib/database';
import { TaskRepository } from '../../data/repositories/TaskRepository';
import { SessionHistory } from '../../components/panels/SessionHistory';

vi.mock('../../lib/i18n', () => ({ getLocale: () => 'en', t: (key: string) => key }));

afterEach(cleanup);

describe('saved history identity', () => {
  it('keeps the expanded run after a new same-second run enters the history', async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    try {
      db.run('CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, task_type TEXT, context TEXT, output TEXT, created_at TEXT)');
      const service = new DatabaseService(db, () => {});
      const append = (context: string, output: string) => db.run(
        'INSERT INTO tasks (project_id, task_type, context, output, created_at) VALUES (?, ?, ?, ?, ?)',
        [1, 'test_plan', context, output, '2027-01-02 12:00:00'],
      );
      append('original input', 'Original persisted output');
      const onLoad = vi.fn();
      const view = render(<SessionHistory sessions={service.getRecentSessions(1)} onLoadSession={onLoad} />);
      const original = () => screen.getByRole('button', { name: /original input/ });
      fireEvent.click(original());
      expect(original()).toHaveAttribute('aria-expanded', 'true');
      append('new input', 'New persisted output');
      view.rerender(<SessionHistory sessions={service.getRecentSessions(1)} onLoadSession={onLoad} />);
      expect(screen.getByRole('button', { name: /new input/ })).toHaveAttribute('aria-expanded', 'false');
      expect(original()).toHaveAttribute('aria-expanded', 'true');
      const row = original().closest('li')!;
      expect(within(row).getByText('Original persisted output')).toBeVisible();
      fireEvent.click(within(row).getByRole('button', { name: 'history.loadSession' }));
      expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ id: 1, context: 'original input', output: 'Original persisted output' }));
      db.run('DELETE FROM tasks WHERE id = 1');
      view.rerender(<SessionHistory sessions={service.getRecentSessions(1)} onLoadSession={onLoad} />);
      expect(screen.getByRole('button', { name: /new input/ })).toHaveAttribute('aria-expanded', 'false');
    } finally { db.close(); }
  });
});


it('repository returns separate identical runs with stable persisted row IDs', async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run('CREATE TABLE tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER, task_type TEXT, context TEXT, output TEXT, created_at TEXT)');
    for (let i = 0; i < 2; i++) db.run('INSERT INTO tasks (project_id, task_type, context, output, created_at) VALUES (?, ?, ?, ?, ?)', [1, 'test_plan', 'same', 'same', '2027-01-02 12:00:00']);
    expect(new TaskRepository(db, () => {}).getRecentSessions(1, 10).map(row => row.id)).toEqual([2, 1]);
  } finally { db.close(); }
});
