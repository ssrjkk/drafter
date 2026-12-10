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
