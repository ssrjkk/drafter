import initSqlJs from 'sql.js';
import { test, expect } from './setup';

test('expanded persisted history stays on the same run across a peer-tab same-second insert', async ({ unlockedPage: page }) => {
  const origin = new URL(page.url()).origin;
  const external: string[] = [];
  await page.context().route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.getByRole('button', { name: /Project backup/ }).click();
  await page.getByRole('textbox', { name: 'Or paste a project backup' }).fill(JSON.stringify({
    format: 'drafter-project', version: 1, project: { name: 'Synthetic history' }, memoryEntries: [],
    tasks: [{ ref: 1, task_type: 'test_plan', context: 'Original input marker', output: 'Original result marker', created_at: '2027-01-02 12:00:00' }],
  }));
  await page.getByRole('button', { name: 'Restore as a new project', exact: true }).click();
  await page.getByRole('button', { name: 'Select project Synthetic history', exact: true }).click();
  await page.getByRole('tab', { name: /History/ }).click();
  const original = page.getByRole('button', { name: /Original input marker/ });
  await original.click();
  await expect(original).toHaveAttribute('aria-expanded', 'true');
  const peer = await page.context().newPage();
  try {
    const peerUrl = new URL('/__synthetic_history_peer', page.url()).href;
    await peer.route(peerUrl, route => route.fulfill({ contentType: 'text/html', body: '<title>Synthetic peer fixture</title>' }));
    await peer.goto(peerUrl);
    // Modify only this test's IndexedDB fixture. No generation/provider request is made.
    const bytes = await peer.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('drafter-db');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        const raw = await new Promise<Uint8Array | ArrayBuffer>((resolve, reject) => {
          const request = db.transaction('database', 'readonly').objectStore('database').get('drafter-db-v1');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        return Array.from(new Uint8Array(raw));
      } finally { db.close(); }
    });
    const SQL = await initSqlJs();
    const fixture = new SQL.Database(Uint8Array.from(bytes));
    let next: number[];
    try {
      const projectId = Number(fixture.exec("SELECT id FROM projects WHERE name = 'Synthetic history'")[0]?.values[0]?.[0]);
      expect(projectId).toBeGreaterThan(0);
      fixture.run('INSERT INTO tasks (project_id, task_type, context, output, created_at) VALUES (?, ?, ?, ?, ?)',
        [projectId, 'test_plan', 'New peer input marker', 'New peer result marker', '2027-01-02 12:00:00']);
      next = Array.from(fixture.export());
    } finally { fixture.close(); }
    await peer.evaluate(async bytes => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('drafter-db');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction('database', 'readwrite');
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.objectStore('database').put(Uint8Array.from(bytes), 'drafter-db-v1');
        });
        const channel = new BroadcastChannel('drafter-database-updates');
        channel.postMessage('committed');
        channel.close();
      } finally { db.close(); }
    }, next);
    const fresh = page.getByRole('button', { name: /New peer input marker/ });
    await expect(fresh).toBeVisible();
    await expect(fresh).toHaveAttribute('aria-expanded', 'false');
    await expect(original).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Original result marker', { exact: true })).toBeVisible();
    await expect(page.getByText('New peer result marker', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Load Session', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Task description input' })).toHaveValue('Original input marker');
    expect(external).toEqual([]);
  } finally { await peer.close(); }
});
