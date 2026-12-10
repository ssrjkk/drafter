import { test, expect, unlockApp } from './setup';

test.describe('Full QA workflow', () => {
  test('complete flow: create project → select task → view chat', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(1500);

    const newBtn = page.locator('button', { hasText: /new|create|add/i }).first();
    await expect(newBtn).toBeVisible({ timeout: 5000 });
    await newBtn.click();

    const nameInput = page.locator('input[placeholder*="project" i], input[placeholder*="name" i], input[aria-label*="project" i]').first();
    await expect(nameInput).toBeVisible({ timeout: 3000 });
    await nameInput.fill('E2E Workflow Project');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);

    const projectCard = page.locator('[role="button"][aria-label^="Select project"]', { hasText: 'E2E Workflow Project' });
    await expect(projectCard).toBeVisible({ timeout: 5000 });

    const reviewTab = page.locator('button', { hasText: /review/i }).first();
    await expect(reviewTab).toBeVisible({ timeout: 3000 });
    await reviewTab.click();
    await page.waitForTimeout(300);

    const taskCard = page.getByRole('button', { name: 'Select task Bug Report', exact: true });
    await expect(taskCard).toBeVisible({ timeout: 3000 });
    await taskCard.click();
    await page.waitForTimeout(500);

    const chatArea = page.getByRole('textbox', { name: 'Task description input', exact: true });
    await expect(chatArea).toBeVisible({ timeout: 5000 });
  });

  test('keyboard shortcuts work', async ({ page }) => {
    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(1000);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    await expect(focused).toBeVisible({ timeout: 3000 });
  });

  test('no JavaScript errors on page load', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('/');
    await unlockApp(page);
    await page.waitForTimeout(2000);

    const criticalErrors = errors.filter(
      e => !e.includes('WebAssembly') && !e.includes('sql') && !e.includes('wasm'),
    );
    expect(criticalErrors).toHaveLength(0);
  });
});
