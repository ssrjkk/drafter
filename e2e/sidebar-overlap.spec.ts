import { test, expect } from './setup';

test.describe('Russian dark workspace', () => {
  test.use({ locale: 'ru-RU', colorScheme: 'dark', viewport: { width: 1397, height: 842 } });

  test('collapsed memory never draws over the next sidebar control', async ({ unlockedPage: page }) => {
    const memory = page.getByRole('button', { name: /Структурированная память/ });
    const backup = page.getByRole('button', { name: /Снимок в браузере/ });
    const contentsId = await memory.getAttribute('aria-controls');
    expect(contentsId).not.toBeNull();
    const wrapper = page.locator('aside [aria-hidden]').filter({ has: page.locator('[id=' + JSON.stringify(contentsId) + ']') });
    const assertClear = async () => {
      await expect(memory).toHaveAttribute('aria-expanded', 'false');
      await expect(wrapper).toHaveCSS('display', 'none');
      // The real pointer click must reach the neighbouring control.
      await backup.click();
      await expect(backup).toHaveAttribute('aria-expanded', 'true');
      await backup.click();
      await expect(backup).toHaveAttribute('aria-expanded', 'false');
    };

    await assertClear();
    for (let i = 0; i < 3; i++) {
      await memory.click();
      await expect(memory).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByText('Записей памяти пока нет', { exact: true })).toBeVisible();
      await memory.click();
      await assertClear();
    }
    const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: innerWidth }));
    expect(widths.page).toBeLessThanOrEqual(widths.viewport);
  });
});
