import { test, expect } from './setup';
import type { Page } from '@playwright/test';

async function createProject(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create new project', exact: true }).click();
  const nameInput = page.getByRole('textbox', { name: /^project name(?:\.\.\.)?$/i });
  await nameInput.fill(name);
  await nameInput.press('Enter');
  const card = page.getByRole('button', { name: 'Select project ' + name, exact: true });
  await expect(card).toBeVisible();
  return card;
}

test.describe('Project management', () => {
  test('create a new project', async ({ unlockedPage: page }) => {
    await createProject(page, 'E2E Test Project');
    await expect(page.getByRole('textbox', { name: 'Project memory notes', exact: true })).toBeVisible();
  });

  test('can select an existing project after a reload', async ({ unlockedPage: page }) => {
    const card = await createProject(page, 'Existing Project');
    await page.reload();
    await card.click();
    await expect(page.getByRole('textbox', { name: 'Project memory notes', exact: true })).toBeVisible();
  });

  test('shows API key button when not configured', async ({ unlockedPage: page }) => {
    await expect(page.getByRole('button', { name: 'AI API key is required', exact: true })).toBeVisible();
  });
});


test('deleting a synthetic project removes both review drafts and leaves another project intact', async ({ unlockedPage: page }) => {
  const origin = new URL(page.url()).origin;
  const external: string[] = [];
  await page.context().route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const prepare = async (name: string, marker: string) => {
    await createProject(page, name);
    await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
    await page.getByRole('button', { name: 'By text', exact: true }).click();
    await page.getByRole('textbox', { name: 'New requirements' }).fill(`${marker} plain text`);
    await page.getByRole('button', { name: 'By ID', exact: true }).click();
    await page.getByRole('textbox', { name: 'New requirements' }).fill(`R1: ${marker} ID text`);
    return page.evaluate(marker => {
      const key = Object.keys(localStorage).find(name => name.startsWith('drafter-review-text-v1:') && localStorage.getItem(name)?.includes(marker));
      if (!key) throw new Error('Synthetic review fixture not saved');
      return key.split(':')[1];
    }, marker);
  };
  const doomed = await prepare('Disposable fixture', 'discard marker');
  const retained = await prepare('Retained fixture', 'keep marker');
  expect(doomed).not.toBe(retained);
  await page.getByRole('button', { name: 'Delete project Disposable fixture', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Select project Disposable fixture', exact: true })).toHaveCount(0);
  const snapshot = await page.evaluate(({ doomed, retained }) => {
    const prefixes = ['drafter-review-v1:', 'drafter-review-text-v1:', 'drafter-review-mode:'];
    return {
      removed: prefixes.map(prefix => localStorage.getItem(prefix + doomed)),
      retained: prefixes.map(prefix => localStorage.getItem(prefix + retained)),
    };
  }, { doomed, retained });
  expect(snapshot.removed).toEqual([null, null, null]);
  expect(snapshot.retained[0]).toContain('keep marker ID text');
  expect(snapshot.retained[1]).toContain('keep marker plain text');
  expect(snapshot.retained[2]).toBe('id');
  expect(external).toEqual([]);
});
