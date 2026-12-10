import { test, expect } from './setup';

const first = `### TC-001: Занятый интервал
Priority: P1
Steps:
1. Выбрать занятый интервал.
Expected result: Прежний интервал сохранён.`;
const second = `### TC-002: Граница переноса
Requirement: R2
Steps:
1. Отправить заявку в 18:00.
Expected result: Отображается подтверждение.`;
const document = `${first}\n\n${second}\n---`;

test.use({ viewport: { width: 360, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });

test('finds and copies one test case, preserves the full response and reopens after reload', async ({ unlockedPage: page }) => {
  const requests: Array<{ messages: { content: string }[] }> = [];
  let response = document;
  await page.route('https://api.openai.com/v1/chat/completions', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({contentType: 'text/event-stream', body: `data: ${JSON.stringify({
      choices: [{delta: {content: response}}],
    })}\n\ndata: [DONE]\n\n`});
  });
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider').selectOption('openai');
  await page.getByLabel('API Key', { exact: true }).fill('sk-proj-synthetic_cases_00000000000000000000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Select task Test Cases', exact: true }).click();
  await page.getByLabel('Task description input').fill('Проверить правила при переносе доставки.');
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  const search = page.getByLabel('Find a test case');
  await expect(search).toBeVisible();
  expect(requests[0].messages.some(message => message.content.includes('### TC-001: Descriptive title'))).toBe(true);
  await search.fill('r2 граница');
  await expect(page.getByText('Cases: 1 / 2')).toBeVisible();
  await expect(page.getByText('Занятый интервал', { exact: true })).toHaveCount(0);
  await page.getByText('Граница переноса', { exact: true }).click();
  await expect(page.getByText('Отображается подтверждение.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Copy case TC-002' }).click();
  await expect(page.getByText('TC-002: Copied')).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(second);

  await page.getByRole('button', { name: 'Original response', exact: true }).click();
  await expect(page.locator('.workspace-result pre')).toHaveText(document);
  await page.getByRole('button', { name: 'Browse test cases', exact: true }).click();
  await expect(search).toHaveValue('r2 граница');
  expect(await page.evaluate(() => window.document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.reload();
  await expect(page.getByLabel('Find a test case')).toBeVisible();
  await expect(page.getByText('Cases: 2 / 2')).toBeVisible();

  response = 'Partial or older response: only keep the raw text.';
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider').selectOption('openai');
  await page.getByLabel('API Key', { exact: true }).fill('sk-proj-synthetic_cases_00000000000000000000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await expect(page.locator('.workspace-result pre')).toHaveText(response);
  await expect(search).toHaveCount(0);
});
