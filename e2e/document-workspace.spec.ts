import { expect, test } from './setup';

test('keeps source and generated result on one desktop spread and stacks them on mobile', async ({ unlockedPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const requirement = 'Покупатель может перенести доставку до 18:00 предыдущего дня. Если интервал занят, система оставляет прежнее время.';
  const result = 'Проверка 1. Попытаться перенести доставку на занятый интервал. Ожидается: прежнее время сохранено.';
  await page.route('https://api.openai.com/v1/chat/completions', route => route.fulfill({
    contentType: 'text/event-stream',
    body: `data: ${JSON.stringify({ choices: [{ delta: { content: result } }] })}\n\ndata: [DONE]\n\n`,
  }));
  await page.getByRole('button', { name: 'AI API key is required' }).click();
  await page.getByLabel('Select the connection provider').selectOption('openai');
  await page.getByLabel('API Key', { exact: true }).fill('sk-proj-synthetic_layout_00000000000000000000');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Select task Test Cases', exact: true }).click();

  const input = page.getByRole('textbox', { name: 'Task description input' });
  await input.fill(requirement);
  const sourceBefore = (await input.boundingBox())!;
  const panel = page.getByRole('region', { name: 'Test case results', exact: true });
  const resultBefore = (await panel.boundingBox())!;
  await expect(page.getByRole('region', { name: 'Run settings' }).getByLabel('Model', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  const output = page.getByText(result, { exact: true });
  await expect(output).toBeVisible();
  expect(await output.evaluate(async node => {
    const fonts = await document.fonts.load('16px "Onest Variable"', node.textContent ?? '');
    return getComputedStyle(node).fontFamily.includes('Onest Variable') && fonts.length > 0;
  })).toBe(true);
  const desktopInput = (await input.boundingBox())!;
  const desktopOutput = (await output.boundingBox())!;
  expect(desktopInput.width).toBeCloseTo(sourceBefore.width, 1);
  expect((await panel.boundingBox())!.x).toBeCloseTo(resultBefore.x, 1);
  expect(desktopOutput.x).toBeGreaterThan(desktopInput.x + desktopInput.width);

  await page.setViewportSize({ width: 360, height: 800 });
  await expect(input).toHaveValue(requirement);
  const mobileInput = (await input.boundingBox())!;
  const mobileOutput = (await output.boundingBox())!;
  expect(mobileOutput.y).toBeGreaterThan(mobileInput.y + mobileInput.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
