import { test, expect } from './setup';
import type { Page } from '@playwright/test';

async function draftProjectNote(page: Page) {
  const panel = page.getByRole('button', { name: /Project backup/ });
  await panel.click();
  await page.getByRole('textbox', { name: 'Or paste a project backup' }).fill(JSON.stringify({
    project: { name: 'Notes backup fixture', memory: 'Original note' },
    memoryEntries: [{ category: 'custom', key: 'Constraint', value: 'Keep other records' }],
  }));
  await page.getByRole('button', { name: 'Restore as a new project' }).click();
  await page.getByRole('button', { name: 'Select project Notes backup fixture' }).click();
  await expect(page.getByRole('textbox', { name: 'Project memory notes' })).toHaveValue('Original note');
  if (await panel.getAttribute('aria-expanded') !== 'true') await panel.click();
  // Simulate a delayed debounce without delaying IndexedDB requests or snapshots.
  await page.evaluate(() => {
    const native = window.setTimeout.bind(window);
    window.setTimeout = (handler, delay, ...args) =>
      native(handler, delay === 1000 ? 60_000 : delay, ...args);
  });
  const latest = '  Latest local note\n\n  with indentation';
  await page.getByRole('textbox', { name: 'Project memory notes' }).fill(latest);
  return latest;
}

async function downloadBackup(page: Page) {
  await page.getByRole('button', { name: 'Prepare backup' }).click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download JSON' }).click(),
  ]);
  const stream = await file.createReadStream();
  if (!stream) throw new Error('Missing download');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

test('portable project backup includes note typed just before preparing it', async ({ unlockedPage: page }) => {
  const latest = await draftProjectNote(page);
  const backup = await downloadBackup(page);
  expect(backup.project.memory).toBe(latest);
  expect(backup.memoryEntries[0].value).toBe('Keep other records');
  expect((await downloadBackup(page)).project.memory).toBe(latest); // Already settled.
});

test('browser snapshot includes notes typed just before saving it', async ({ unlockedPage: page }) => {
  const latest = await draftProjectNote(page);
  await page.getByRole('button', { name: /Browser snapshot/ }).click();
  await page.getByRole('button', { name: 'Save local snapshot' }).click();
  await expect(page.getByText('Local snapshot saved')).toBeVisible();
  expect(await page.evaluate(() => {
    const snapshot = JSON.parse(localStorage.getItem('drafter-sync-backup-data') ?? 'null');
    return [snapshot.projects[0].memory, snapshot.memoryEntries[0].value];
  })).toEqual([latest, 'Keep other records']);
});

test('rejected note persistence refuses stale backups and allows a reviewed retry', async ({ unlockedPage: page }) => {
  const latest = await draftProjectNote(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    Object.defineProperty(window, 'restoreFixtureDatabaseWrites', { value: () => { IDBObjectStore.prototype.put = original; } });
    IDBObjectStore.prototype.put = function(value, key) {
      if (key === 'drafter-db-v1') throw new DOMException('Synthetic persistence refusal', 'QuotaExceededError');
      return original.call(this, value, key);
    };
  });
  await page.getByRole('button', { name: 'Prepare backup' }).click();
  await expect(page.getByText('Could not prepare the backup. Check that project notes are saved and try again.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download JSON' })).toHaveCount(0);
  await page.getByRole('button', { name: /Browser snapshot/ }).click();
  await page.getByRole('button', { name: 'Save local snapshot' }).click();
  await expect(page.getByText('Could not save the local snapshot.')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('drafter-sync-backup-data'))).toBeNull();
  await expect(page.getByRole('textbox', { name: 'Project memory notes' })).toHaveValue(latest);
  // Restore normal writes and try again, without retyping the unsaved note.
  await page.evaluate(() => {
    const fixture = window as Window & { restoreFixtureDatabaseWrites: () => void };
    fixture.restoreFixtureDatabaseWrites();
  });
  expect((await downloadBackup(page)).project.memory).toBe(latest);
  await page.getByRole('button', { name: 'Save local snapshot' }).click();
  await expect(page.getByText('Local snapshot saved')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('drafter-sync-backup-data') ?? 'null').projects[0].memory)).toBe(latest);
});
