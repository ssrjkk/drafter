import { test, expect, unlockApp } from './setup';

test.describe('Full QA workflow', () => {
  test('complete flow: create project → select task → view chat', async ({ unlockedPage: page }) => {
    await page.getByRole('button', { name: 'Create new project', exact: true }).click();
    const name = page.getByRole('textbox', { name: /^project name(?:\.\.\.)?$/i });
    await name.fill('E2E Workflow Project');
    await name.press('Enter');
    await expect(page.getByRole('button', { name: 'Select project E2E Workflow Project', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Select task Bug Report', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Task description input', exact: true });
    await input.fill('The delivery date remains unchanged.');
    await expect(input).toHaveValue('The delivery date remains unchanged.');
    await expect(page.getByText('Working copy saved in this browser', { exact: true })).toBeVisible();
  });

  test('keyboard shortcuts open and dismiss the command palette', async ({ unlockedPage: page }) => {
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: /command palette/i });
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  });

  test('no JavaScript errors on page load', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto('/');
    await unlockApp(page);
    await expect(page.getByRole('button', { name: 'Select task Bug Report', exact: true })).toBeVisible();
    expect(errors).toHaveLength(0);
  });
});
