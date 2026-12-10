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
  await page.getByLabel('Select the connection provider', { exact: true }).selectOption('groq');
  await page.getByLabel('API Key', { exact: true }).fill('gsk_regression_test_key_0000000000000000000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Key set')).toBeVisible();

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

test('requires a key for the selected provider and blocks image analysis on a text-only model', async ({ unlockedPage: page }) => {
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider', { exact: true }).selectOption('groq');
  await page.getByLabel('API Key', { exact: true }).fill('gsk_synthetic_browser_key_00000000000000000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await page.getByRole('button', { name: 'Select task Screenshot', exact: true }).click();
  const image = { name: 'audit.png', mimeType: 'image/png', buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4+PEjAAWqAtSTD7mmAAAAAElFTkSuQmCC', 'base64',
  ) };
  await page.locator('input[type=file][accept="image/*"]').setInputFiles(image);
  await expect(page.getByRole('img', { name: 'Screenshot preview' })).toBeVisible();
  await expect(page.getByText('Select an image-capable model to analyze the screenshot.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled();

  await page.getByLabel('Provider', { exact: true }).selectOption('openai');
  await expect(page.getByText('Select an image-capable model to analyze the screenshot.')).toBeHidden();
  await expect(page.getByRole('button', { name: 'AI API key is required' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Execute', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Select the connection provider', { exact: true })).toHaveValue('openai');
});

test('can opt into an encrypted provider connection and reuse it after reloading', async ({ unlockedPage: page }) => {
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider', { exact: true }).selectOption('groq');
  await page.getByLabel('API Key', { exact: true }).fill('gsk_synthetic_browser_key_00000000000000000');
  await page.getByRole('button', { name: 'Create a master password to keep keys', exact: true }).click();
  await page.getByLabel('Master password', { exact: true }).fill('SyntheticVault123!');
  await page.getByLabel('Confirm password', { exact: true }).fill('SyntheticVault123!');
  await page.getByRole('button', { name: 'Create Password', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: /API Key.*Groq/i });
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Key set', { exact: true })).toBeVisible();

  await page.reload();
  await page.getByLabel('Master password', { exact: true }).fill('SyntheticVault123!');
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await page.getByRole('button', { name: 'Select task Test Cases', exact: true }).click();
  await page.getByLabel('Provider', { exact: true }).selectOption('groq');
  await expect(page.getByText('Key set', { exact: true })).toBeVisible();
});

test('offers the verified OpenAI catalog and sends its current token limit field', async ({ unlockedPage: page }) => {
  const requests: Array<Record<string, unknown>> = [];
  await page.route('https://api.openai.com/v1/chat/completions', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: 'data: {"choices":[{"delta":{"content":"Synthetic catalog result"}}]}\n\ndata: [DONE]\n\n',
    });
  });
  await page.getByRole('button', {name: 'AI API key is required'}).click();
  const providers = page.getByLabel('Select the connection provider');
  await expect(providers.getByRole('option')).toHaveCount(8);
  await expect(providers.getByRole('option', {name: 'Lepton AI'})).toHaveCount(0);
  await providers.selectOption('openai');
  await page.getByLabel('API Key', {exact: true}).fill('sk-proj-synthetic_catalog_00000000000000000000');
  await page.getByRole('button', {name: 'Save', exact: true}).click();
  await page.getByRole('button', {name: 'Select task Test Cases', exact: true}).click();
  await expect(page.getByLabel('Model', {exact: true})).toHaveValue('gpt-6.2-sol');
  await page.getByLabel('Task description input').fill('Check date formats on the delivery page.');
  await page.getByRole('button', {name: 'Execute', exact: true}).click();
  await expect(page.getByText('Synthetic catalog result', {exact: true})).toBeVisible();
  expect(requests).toEqual([expect.objectContaining({model: 'gpt-6.2-sol', max_completion_tokens: 16384})]);
  expect(requests[0]).not.toHaveProperty('max_tokens');
});
