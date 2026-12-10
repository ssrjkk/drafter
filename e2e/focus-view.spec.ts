import { expect, test } from './setup';

test('focus view enlarges the working document and keeps drafts and project access intact', async ({ unlockedPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = page.getByRole('complementary', { name: 'Projects and tools' });
  const focus = page.getByRole('button', { name: 'Focus view (hide project panel)' });
  const editor = page.getByRole('textbox', { name: 'Unassigned task description' });
  const text = 'Check the delivery editor with a long draft and retain it when changing the layout.';
  await editor.fill(text);
  await expect(panel).toBeVisible();
  const normal = (await page.locator('main').boundingBox())!.width;
  await focus.click();
  await expect(focus).toHaveAttribute('aria-pressed', 'true');
  await expect(panel).toBeHidden();
  expect((await page.locator('main').boundingBox())!.width).toBeGreaterThan(normal + 100);
  await expect(editor).toHaveValue(text);
  await page.reload();
  await expect(panel).toBeHidden();
  await expect(focus).toHaveAttribute('aria-pressed', 'true');
  await expect(editor).toHaveValue(text);

  await page.setViewportSize({ width: 320, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole('link', { name: /Personal draft.*Projects and tools/ }).click();
  await expect(focus).toHaveAttribute('aria-pressed', 'false');
  await expect(panel).toBeFocused();
  await panel.getByRole('link', { name: 'Back to work' }).click();
  await expect(page.locator('main')).toBeFocused();
  await expect(editor).toHaveValue(text);
});
