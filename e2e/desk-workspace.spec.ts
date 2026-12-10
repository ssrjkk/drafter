import { expect, test } from './setup';

test.use({ viewport: { width: 320, height: 760 }, locale: 'ru-RU', colorScheme: 'dark' });

test('switches between a project and a personal draft without searching the page or moving text', async ({ unlockedPage: page }) => {
  const input = page.getByRole('textbox', { name: 'Описание новой задачи', exact: true });
  const scope = page.locator('.desk-context-jump');
  const projects = page.getByRole('complementary', { name: 'Проекты и инструменты' });
  await expect(scope).toHaveText(/Личный черновик/);
  await input.fill('Личная заметка: сохранить старый интервал.');
  await scope.click();
  await expect(projects).toBeFocused();
  await projects.getByRole('button', { name: 'Создать проект', exact: true }).click();
  await projects.getByRole('textbox', { name: 'Название проекта...', exact: true }).fill('Доставка');
  await projects.getByRole('button', { name: 'Создать проект', exact: true }).filter({ hasText: 'Создать проект' }).click();
  await expect(scope).toHaveText(/Доставка/);
  await projects.getByRole('link', { name: 'К рабочему экрану', exact: true }).click();
  await expect(page.locator('main')).toBeFocused();
  await expect(input).toHaveValue('');
  await input.fill('Заметка для проекта: запретить перенос после 18:00.');
  await scope.click();
  await projects.getByRole('button', { name: 'Личный черновик', exact: true }).click();
  await expect(input).toHaveValue('Личная заметка: сохранить старый интервал.');
  await projects.getByRole('button', { name: 'Выбрать проект Доставка' }).click();
  await expect(input).toHaveValue('Заметка для проекта: запретить перенос после 18:00.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('recovers from an empty filter and opens one matching format by keyboard', async ({ unlockedPage: page }) => {
  const input = page.getByRole('textbox', { name: 'Описание новой задачи', exact: true });
  await input.fill('После ошибки форма теряет выбранное время.');
  await page.getByRole('button', { name: 'Выбрать тип результата', exact: true }).click();
  const search = page.getByRole('textbox', { name: /поиск модулей/i });
  await search.fill('неподходящий запрос');
  await expect(page.getByRole('button', { name: 'Сбросить фильтры', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(search).toBeFocused();
  await search.fill('ожидаемое и фактическое');
  await expect(page.getByText('Подходящих форматов: 1', { exact: true })).toBeVisible();
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: 'Баг-репорт', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Поле описания задачи', exact: true })).toHaveValue('После ошибки форма теряет выбранное время.');
});
