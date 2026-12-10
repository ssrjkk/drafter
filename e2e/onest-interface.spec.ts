import { test, expect } from './setup';
import type { Locator } from '@playwright/test';

async function expectOnest(locator: Locator) {
  await expect(locator).toBeVisible();
  expect(await locator.evaluate(async element => {
    const loaded = await document.fonts.load('700 16px "Onest Variable"', 'Доставка Ґанок Łódź');
    return loaded.length > 0 && loaded.every(face => face.status === 'loaded') &&
      getComputedStyle(element).fontFamily.split(',')[0]?.includes('Onest Variable');
  })).toBe(true);
}

test.use({ locale: 'ru-RU', colorScheme: 'dark', viewport: { width: 360, height: 800 } });

test('uses local Onest for the workspace, dialogs, comparison and history', async ({ unlockedPage: page }) => {
  const fontRequests: string[] = [];
  page.on('request', request => { if (request.url().includes('.woff2')) fontRequests.push(request.url()); });
  await page.reload();
  await expectOnest(page.getByRole('heading', { name: 'Новая задача' }));
  await expectOnest(page.getByRole('textbox', { name: 'Описание новой задачи', exact: true }));
  await page.getByRole('button', { name: 'Требуется API ключ AI', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expectOnest(dialog.getByLabel('Выбор провайдера для подключения'));
  await expectOnest(dialog.getByLabel('API ключ', { exact: true }));
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('tab', { name: 'Сравнение требований', exact: true }).click();
  await expectOnest(page.getByRole('textbox', { name: 'Предыдущие требования', exact: true }));
  await page.getByRole('textbox', { name: 'Предыдущие требования', exact: true }).fill('Требование до правки.');
  await page.getByRole('textbox', { name: 'Новые требования', exact: true }).fill('Требование после правки.');
  await expectOnest(page.getByRole('region', { name: 'Изменения по строкам' }).getByText('Требование после правки.', { exact: true }));
  await page.getByRole('tab', { name: 'История', exact: true }).click();
  await expectOnest(page.locator('.workspace-paper h2'));
  const theme = page.getByRole('button', { name: 'Тёмная тема', exact: true });
  await expect(theme).toHaveAttribute('aria-pressed', 'true');
  await theme.click();
  await expect(page.locator('html')).toHaveClass(/light/);
  await page.reload();
  await expect(theme).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(fontRequests.some(url => /onest-cyrillic/.test(url))).toBe(true);
  expect(fontRequests.every(url => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
});

test('finds a saved run by localized task name and expands it without covering other rows', async ({ unlockedPage: page }) => {
  await page.route('https://api.openai.com/v1/chat/completions', route => route.fulfill({
    contentType: 'text/event-stream',
    body: 'data: {"choices":[{"delta":{"content":"Проверка записи в журнале."}}]}\n\ndata: [DONE]\n\n',
  }));
  await page.getByRole('button', { name: 'Создать проект', exact: true }).click();
  await page.getByRole('textbox', { name: 'Название проекта...', exact: true }).fill('Журнал QA');
  await page.getByRole('button', { name: 'Создать проект', exact: true }).filter({ hasText: 'Создать проект' }).click();
  await page.getByRole('button', { name: 'Select project Журнал QA' }).click();
  await page.getByRole('button', { name: 'Выбрать задачу Тест-кейсы', exact: true }).click();
  await page.getByRole('button', { name: 'Требуется API ключ AI', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Выбор провайдера для подключения').selectOption('openai');
  await dialog.getByLabel('API ключ', { exact: true }).fill('sk-proj-synthetic_journal_00000000000000000000');
  await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Поле описания задачи', exact: true });
  const run = page.getByRole('button', { name: 'Выполнить', exact: true });
  for (const title of ['Сценарий А', 'Сценарий Б']) {
    await input.fill(title);
    await run.click();
    await expect(run).toBeEnabled();
  }
  await page.getByRole('tab', { name: /История/ }).click();
  await page.locator('.journal-search').fill('тест-кейсы');
  const rows = page.locator('.journal-open');
  await expect(rows).toHaveCount(2);
  await rows.first().focus();
  await page.keyboard.press('Enter');
  await expect(rows.first()).toHaveAttribute('aria-expanded', 'true');
  const preview = page.locator('.journal-preview').filter({ hasText: 'Проверка записи в журнале.' });
  await expect(preview).toBeVisible();
  expect((await rows.last().boundingBox())!.y).toBeGreaterThanOrEqual((await preview.boundingBox())!.y + (await preview.boundingBox())!.height - 1);
  await preview.getByRole('button').click();
  await expect(input).toHaveValue('Сценарий Б');
});
