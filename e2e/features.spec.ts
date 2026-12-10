import { test, expect, unlockApp } from './setup';

test.describe('Memory management', () => {
  test('memory section is accessible', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(1000);

    const memorySection = page.locator('text=/memory|structured/i').first();
    await expect(memorySection).toBeVisible({ timeout: 5000 });
  });

  test('category select is accessible', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(1000);

    const memoryAccordion = page.locator('button', { hasText: 'Structured Memory' }).first();
    await expect(memoryAccordion).toBeVisible({ timeout: 5000 });
    await memoryAccordion.click();

    const categorySelect = page.locator('select[aria-label="Memory category"]');
    await expect(categorySelect).toBeVisible({ timeout: 5000 });
  });
});

test.describe('Export functionality', () => {
  test('export buttons are visible', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(1000);

    const teamAccordion = page.locator('button', { hasText: 'Project backup' }).first();
    await expect(teamAccordion).toBeVisible({ timeout: 5000 });
    await teamAccordion.click();

    await expect(page.getByText('Select a project to make a backup.')).toBeVisible();
    await expect(page.getByLabel('Open JSON file')).toBeVisible();
  });
});

test.describe('Cloud sync', () => {
  test('sync section is accessible', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(1000);

    const syncSection = page.getByRole('button', { name: /Browser snapshot/ });
    await expect(syncSection).toBeVisible({ timeout: 5000 });
  });
});
