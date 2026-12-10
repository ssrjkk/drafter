import { test, expect } from './setup';

for (const [device, viewport] of [
  ['desktop', { width: 1366, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test.describe(device, () => {
    test.use({ viewport });

    test('opens the editor, keeps the draft, and lets users change tasks', async ({ unlockedPage: page }) => {
      const search = page.getByRole('textbox', { name: 'Search task modules' });
      const editor = page.getByRole('textbox', { name: 'Task description input' });
      await expect(search).toBeVisible();
      await expect(editor).toHaveCount(0);

      const testPlan = page.getByRole('button', { name: 'Select task Test Plan', exact: true });
      await testPlan.focus();
      await testPlan.press('Enter');
      await expect(page.getByRole('heading', { name: 'Test Plan', exact: true })).toBeVisible();
      await expect(search).toHaveCount(0);
      await expect(editor).toBeVisible();
      for (const name of ['Provider', 'Model']) {
        const select = page.getByRole('combobox', { name, exact: true });
        await expect(select).toBeVisible();
        const bounds = await select.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
      }
      const change = page.getByRole('button', { name: 'Change task', exact: true });
      await expect(change).toBeFocused();
      await expect(change).toHaveAttribute('aria-expanded', 'false');

      await editor.fill('Keep this draft while selecting a different task.');
      await change.click();
      await expect(search).toBeFocused();
      await search.fill('bug');
      await page.getByRole('button', { name: 'Select task Bug Report', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Bug Report', exact: true })).toBeVisible();
      await expect(search).toHaveCount(0);
      await expect(editor).toHaveValue('');
      await editor.fill('Independent bug report');
      await change.click();
      await testPlan.click();
      await expect(editor).toHaveValue('Keep this draft while selecting a different task.');
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Test Plan', exact: true })).toBeVisible();
      await expect(editor).toHaveValue('Keep this draft while selecting a different task.');
    });
  });
}

test('can leave the screenshot tool without restarting', async ({ unlockedPage: page }) => {
  await page.getByRole('button', { name: 'Select task Screenshot', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Screenshot', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: /History/ })).toBeVisible();
  await page.getByRole('button', { name: 'Change task', exact: true }).click();
  await page.getByRole('button', { name: 'Select task Test Plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Test Plan', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Task description input' })).toBeVisible();
});

test.describe('localized library on a narrow mobile screen', () => {
  test.use({ locale: 'ru-RU', colorScheme: 'dark', viewport: { width: 360, height: 800 } });

  test('searches task names and result descriptions in Russian without clipping', async ({ unlockedPage: page }) => {
    const search = page.getByRole('textbox', { name: /поиск модулей/i });
    await search.fill('ожидаемое и фактическое');
    const action = page.getByRole('button', { name: 'Выбрать задачу Баг-репорт', exact: true });
    await expect(action).toBeVisible();
    await expect(page.getByRole('button', { name: 'Выбрать задачу Тест-кейсы', exact: true })).toHaveCount(0);
    await action.focus();
    await action.press('Enter');
    await expect(page.getByRole('heading', { name: 'Баг-репорт', exact: true })).toBeVisible();
    await page.getByRole('region', { name: 'Настройки запуска' }).getByRole('button', { name: 'Требуется API ключ AI', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    const width = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, screen: innerWidth }));
    expect(width.content).toBeLessThanOrEqual(width.screen);
  });
});
