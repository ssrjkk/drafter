import { test, expect } from './setup';

test('uses the selected model on the first run and displays provider failures', async ({ unlockedPage: page }) => {
  const requests: Array<{ model: string }> = [];
  await page.route('https://api.groq.com/openai/v1/chat/completions', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({
      status: 400,
      json: { error: { message: 'The test provider rejected the request.' } },
    });
  });
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('API Key', { exact: true }).fill('gsk_regression_test_key_0000000000000000000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('API Connected')).toBeVisible();

  await page.getByRole('button', { name: /^Select task / }).first().click();
  await page.locator('select[aria-label="Provider"]').selectOption('groq');
  const model = page.locator('select[aria-label="Model"]');
  const initial = await model.inputValue();
  const options = await model.locator('option').evaluateAll(elements => elements.map(el => (el as HTMLOptionElement).value));
  const alternate = options.find(value => value !== initial);
  expect(alternate).toBeDefined();
  await model.selectOption(alternate!);
  await page.getByLabel('Task description input').fill('Generate a QA test plan for the login screen.');
  const execute = page.getByRole('button', { name: /execute/i });
  await execute.click();

  await expect(page.getByRole('alert').filter({ hasText: 'The test provider rejected the request.' })).toBeVisible();
  expect(requests).toEqual([expect.objectContaining({ model: alternate })]);
  await expect(execute).toBeEnabled();
});
