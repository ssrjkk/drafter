import { test, expect, unlockApp } from './setup';

test.describe('App launch', () => {
  test('opens the workspace on a clean profile without modal setup', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('page has title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Drafter/);
  });

  test('shows database error retry button on db failure', async ({ page }) => {
    await page.route('**/*.wasm', route => route.abort());
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Database Error', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
  });
});
