import { test, expect } from './setup';
import type { Page } from '@playwright/test';

const path = 'https://api.groq.com/openai/v1/chat/completions';
const output = 'A saved working-copy result.';
const stream = (text: string) => `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`;

async function openEditor(page: Page) {
  await page.getByRole('button', { name: 'Select task Test Cases', exact: true }).click();
  return page.getByRole('textbox', { name: 'Task description input' });
}

async function connect(page: Page) {
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider').selectOption('groq');
  await page.getByLabel('API Key', { exact: true }).fill('gsk_fixture_working_copy_0000000000000000');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
}

async function project(page: Page, name: string) {
  await page.getByRole('button', { name: 'Create new project' }).click();
  const field = page.getByRole('textbox', { name: 'Project name' });
  await field.fill(name);
  await field.press('Enter');
  await expect(page.getByRole('button', { name: 'Select project ' + name, exact: true })).toBeVisible();
}

test('a personal result and its original input survive a failed run and reload', async ({ unlockedPage: page }) => {
  await connect(page);
  const input = await openEditor(page);
  let requests = 0;
  await page.route(path, async (route) => {
    requests++;
    if (requests === 1) await route.fulfill({ contentType: 'text/event-stream', body: stream(output) });
    else await route.fulfill({ status: 400, json: { error: { message: 'Synthetic failure' } } });
  });
  await input.fill('Source text for the first run.');
  const execute = page.getByRole('button', { name: 'Execute', exact: true });
  await execute.click();
  await expect(page.getByText(output, { exact: true })).toBeVisible();
  await input.fill('Changed draft must not re-label the original result.');
  await execute.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Synthetic failure' })).toBeVisible();
  await expect(page.getByText(output, { exact: true })).toBeVisible();
  await expect(page.getByText(/previous result.*different version/i)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Test Cases', exact: true })).toBeVisible();
  await expect(input).toHaveValue('Changed draft must not re-label the original result.');
  await expect(page.getByText(output, { exact: true })).toBeVisible();
});

test('switching projects never shows the previous draft or result', async ({ unlockedPage: page }) => {
  await project(page, 'Project Alpha');
  await connect(page);
  const input = await openEditor(page);
  await input.fill('Alpha only.');
  await page.route(path, route => route.fulfill({ contentType: 'text/event-stream', body: stream(output) }));
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await expect(page.getByText(output, { exact: true })).toBeVisible();
  await project(page, 'Project Bravo');
  await expect(input).toHaveValue('');
  await expect(page.getByText(output, { exact: true })).toHaveCount(0);
  await input.fill('Bravo only.');
  await page.getByRole('button', { name: 'Select project Project Alpha', exact: true }).click();
  await expect(input).toHaveValue('Alpha only.');
  await expect(page.getByText(output, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Select project Project Bravo', exact: true }).click();
  await expect(input).toHaveValue('Bravo only.');
  await expect(page.getByText(output, { exact: true })).toHaveCount(0);
});

test('stopping a run leaves editable input and permits a new run', async ({ unlockedPage: page }) => {
  await connect(page);
  const input = await openEditor(page);
  await input.fill('Keep this description when stopping.');
  let release!: () => void;
  const waiting = new Promise<void>(done => { release = done; });
  let requests = 0;
  await page.route(path, async (route) => {
    const sequence = ++requests;
    if (sequence === 1) await waiting;
    await route.fulfill({ contentType: 'text/event-stream', body: stream(sequence === 1 ? 'Cancelled result.' : output) }).catch(() => {});
  });
  const execute = page.getByRole('button', { name: 'Execute', exact: true });
  try {
    const started = page.waitForRequest(path);
    await execute.click();
    await started;
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(input).toHaveValue('Keep this description when stopping.');
    await expect(execute).toBeEnabled();
    release();
    await execute.click();
    await expect(page.getByText(output, { exact: true })).toBeVisible();
    await expect(page.getByText('Cancelled result.', { exact: true })).toHaveCount(0);
  } finally { release(); }
});
