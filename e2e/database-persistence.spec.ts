import { test, expect, unlockApp } from './setup';
import type { Page } from '@playwright/test';

async function createProject(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create new project' }).click();
  const field = page.getByRole('textbox', { name: 'Project name' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: 'Select project ' + name })).toBeVisible();
}

test('keeps projects written independently by two tabs', async ({ page, context }) => {
  await page.goto('/');
  await unlockApp(page);
  const second = await context.newPage();
  await second.goto('/');
  await unlockApp(second);
  await Promise.all([
    createProject(page, 'First tab project'),
    createProject(second, 'Second tab project'),
  ]);
  await page.reload();
  await unlockApp(page);
  await expect(page.getByRole('button', { name: 'Select project Second tab project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Select project First tab project' })).toBeVisible({ timeout: 2000 });
});

test('clears persisted history and keeps it empty after reloading', async ({ unlockedPage: page }) => {
  await page.route('https://api.groq.com/openai/v1/chat/completions', route => route.fulfill({
    status: 200,
    contentType: 'text/event-stream',
    body: 'data: {"choices":[{"delta":{"content":"QA report ready."}}]}\n\ndata: [DONE]\n\n',
  }));
  await createProject(page, 'History project');
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider', { exact: true }).selectOption('groq');
  await page.getByLabel('API Key', { exact: true }).fill('gsk_regression_test_key_0000000000000000000');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: /^Select task / }).first().click();
  await page.locator('select[aria-label="Provider"]').selectOption('groq');
  await page.getByLabel('Task description input').fill('Create a QA test plan for the sign-in page.');
  const execute = page.getByRole('button', { name: /execute/i });
  await execute.click();
  await expect(page.getByText('QA report ready.', { exact: true })).toBeVisible();
  await expect(execute).toBeEnabled();
  const history = page.getByRole('tab', { name: /History/ });
  await history.click();
  const clear = page.getByRole('button', { name: /clear all/i });
  await expect(clear).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await clear.click();
  await expect(clear).toBeHidden();

  await page.reload();
  await unlockApp(page);
  await page.getByRole('button', { name: 'Select project History project' }).click();
  await history.click();
  await expect(clear).toBeHidden();
});
