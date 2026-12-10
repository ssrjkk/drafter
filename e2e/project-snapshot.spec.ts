import { test, expect } from './setup';

test('imports project copies with the same name and backs up all their memory without an AI key', async ({ unlockedPage: page }) => {
  const openImport = async () => {
    const field = page.getByRole('textbox', { name: 'Import project data' });
    const accordion = page.getByRole('button', { name: /Team Features/ });
    if (await accordion.getAttribute('aria-expanded') !== 'true') await accordion.click();
    return field;
  };

  for (const [index, value] of ['First project memory', 'Second project memory'].entries()) {
    const field = await openImport();
    await field.fill(JSON.stringify({
      project: { id: 1, name: 'Same project name', memory: 'Project instructions' },
      memoryEntries: [{ id: 1, project_id: 1, category: 'custom', key: 'Memory', value }],
    }));
    await page.getByRole('button', { name: 'Import Project', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Select project Same project name', exact: true })).toHaveCount(index + 1);
  }

  await page.getByRole('button', { name: /Cloud Sync/ }).click();
  const save = page.getByRole('button', { name: 'Save local snapshot' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Local snapshot saved')).toBeVisible();
  expect(await page.evaluate(() => {
    const snapshot = JSON.parse(localStorage.getItem('drafter-sync-backup-data') ?? 'null');
    return {
      names: snapshot.projects.map((p: { name: string }) => p.name),
      projectIds: new Set(snapshot.memoryEntries.map((e: { project_id: number }) => e.project_id)).size,
      values: snapshot.memoryEntries.map((e: { value: string }) => e.value).sort(),
    };
  })).toEqual({
    names: ['Same project name', 'Same project name'],
    projectIds: 2,
    values: ['First project memory', 'Second project memory'],
  });
  expect(await page.getByRole('button', { name: 'Send invitation' }).count()).toBe(0);
});
