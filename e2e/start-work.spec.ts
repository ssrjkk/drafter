import { expect, test } from './setup';

test.describe('start and resume from the first mobile screen', () => {
  test.use({ viewport: { width: 360, height: 800 }, locale: 'ru-RU', colorScheme: 'dark' });

  test('start in plain text and resume the selected task without a demo or a key', async ({ unlockedPage: page }) => {
    await expect(page.getByText('Изменились правила переноса доставки', { exact: true })).toHaveCount(0);
    const input = page.getByRole('textbox', { name: 'Описание новой задачи', exact: true });
    await expect(input).toBeInViewport();
    await input.fill('Если выбранный интервал занят, оставить прежний.');
    await page.getByRole('button', { name: 'Выбрать тип результата', exact: true }).click();
    await expect(page.getByRole('textbox', { name: /поиск модулей/i })).toBeFocused();
    await page.getByRole('button', { name: 'Выбрать задачу Баг-репорт', exact: true }).click();
    const classified = page.getByRole('textbox', { name: 'Поле описания задачи', exact: true });
    await expect(classified).toHaveValue('Если выбранный интервал занят, оставить прежний.');
    await classified.fill('После ошибки форма сбрасывает прежний интервал.');
    await expect(page.getByText('Рабочий черновик сохранён в этом браузере', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Баг-репорт', exact: true })).toBeVisible();
    await expect(classified).toBeInViewport();
    await expect(classified).toHaveValue('После ошибки форма сбрасывает прежний интервал.');

    await page.getByRole('button', { name: 'Новая задача', exact: true }).click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
  });

  test('an unassigned draft is recoverable and cannot overwrite an existing task', async ({ unlockedPage: page }) => {
    const input = page.getByRole('textbox', { name: 'Описание новой задачи', exact: true });
    await input.fill('Отдельная рабочая заметка без типа.');
    await expect(page.getByText('Рабочий черновик сохранён в этом браузере', { exact: true })).toBeVisible();
    await page.reload();
    await expect(input).toHaveValue('Отдельная рабочая заметка без типа.');
    await page.getByRole('button', { name: 'Выбрать задачу Баг-репорт', exact: true }).click();
    const classified = page.getByRole('textbox', { name: 'Поле описания задачи', exact: true });
    await classified.fill('Рабочая запись в баг-репортах.');
    await page.getByRole('button', { name: 'Новая задача', exact: true }).click();
    await input.fill('Новая отдельная заметка.');
    await page.getByRole('button', { name: 'Выбрать задачу Баг-репорт', exact: true }).click();
    await expect(classified).toHaveValue('Рабочая запись в баг-репортах.');
    await expect(page.getByText(/Черновик без типа остался/)).toBeVisible();
    await page.getByRole('button', { name: 'Новая задача', exact: true }).click();
    await expect(input).toHaveValue('Новая отдельная заметка.');
  });
});
