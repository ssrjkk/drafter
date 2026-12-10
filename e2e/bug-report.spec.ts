import { expect, test } from './setup';

const report = `### Title
Форма сбрасывает выбранное время
### Actual
Система показывает «Интервал занят» и очищает поле.
### Expected
—
### Steps
1. Выбрать уже занятый интервал.
2. Нажать «Подтвердить».
### Environment
—
### Evidence
Сообщение: «Интервал занят».
### Open questions
- Какое значение должно оставаться в поле после ошибки?
---`;
const original = 'Нажимаю «Подтвердить» с занятым интервалом. Форма очищает поле.';

test.use({ viewport: { width: 360, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });

test('keeps facts and unanswered questions distinct and preserves the original response', async ({ unlockedPage: page }) => {
  let content = report;
  const systemPrompts: string[] = [];
  await page.route('https://api.openai.com/v1/chat/completions', route => {
    const request = route.request().postDataJSON() as { messages: Array<{ content: string }> };
    systemPrompts.push(request.messages.map(message => message.content).join('\n'));
    return route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`,
    });
  });
  await page.getByRole('button', { name: 'Select task Bug Report', exact: true }).click();
  const setup = async () => {
    await page.getByRole('region', { name: 'Run settings' }).getByRole('button', { name: 'AI API key is required' }).click();
    await page.getByLabel('Select the connection provider').selectOption('openai');
    await page.getByLabel('API Key', { exact: true }).fill('sk-proj-synthetic_report_00000000000000000000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
  };
  await setup();
  await page.getByLabel('Task description input').fill(original);
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  const draft = page.getByRole('article', { name: 'Форма сбрасывает выбранное время' });
  await expect(draft).toBeVisible();
  await expect(draft.getByText('Actual behavior', { exact: true })).toBeVisible();
  await expect(draft.getByText('Not provided', { exact: true })).toHaveCount(2);
  await expect(draft.getByText('Какое значение должно оставаться в поле после ошибки?', { exact: true })).toBeVisible();
  expect(systemPrompts[0]).toContain('Do not invent reproducibility');
  expect(systemPrompts[0]).toContain('### Open questions');

  await page.getByRole('button', { name: 'Copy for issue tracker', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: /^Copied$/ })).toBeVisible();
  const formatted = await page.evaluate(() => navigator.clipboard.readText());
  expect(formatted).toContain('## Expected behavior\nNot provided');
  expect(formatted).toContain('## What to clarify\n- Какое значение');
  await page.getByRole('button', { name: 'Copy output to clipboard', exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(report);
  await page.getByRole('button', { name: 'Original response', exact: true }).click();
  await expect(page.locator('.workspace-result pre')).toHaveText(report);
  await page.getByRole('button', { name: 'Back to report', exact: true }).click();
  await expect(draft).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.reload();
  await expect(draft).toBeVisible();

  content = 'This legacy response has no strict format.';
  await setup();
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await expect(page.locator('.workspace-result pre')).toHaveText(content);
  await expect(draft).toHaveCount(0);
});
