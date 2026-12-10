import { expect, test } from './setup';

test('the first screen demonstrates a real requirements comparison and opens the personal review', async ({ unlockedPage: page }) => {
  const preview = page.getByRole('region', { name: 'The delivery cutoff moved' });
  await expect(preview).toBeVisible();
  await expect(preview.getByText('Sample review · Delivery')).toBeVisible();
  await expect(preview.getByRole('button', { name: /^R1 / })).toHaveAttribute('aria-pressed', 'true');
  await expect(preview.getByText(/until 18:00 inclusive/)).toBeVisible();
  await expect(preview.getByText('Recheck both sides of the time boundary.')).toBeVisible();

  await preview.getByRole('button', { name: /^R3 / }).click();
  await expect(preview.getByText('Notify the customer by email.')).toBeVisible();
  await expect(preview.getByText('Not in this version')).toBeVisible();
  await preview.getByRole('button', { name: /^R4 / }).click();
  await expect(preview.getByText(/once per calendar day/)).toBeVisible();
  await expect(preview.getByRole('button', { name: /^R4 / })).toHaveAttribute('aria-pressed', 'true');

  const previous = page.getByRole('textbox', { name: 'Previous requirements', exact: true });
  await preview.getByRole('button', { name: 'Review my requirements' }).click();
  await expect(previous).toBeFocused();
  await expect(previous).toHaveValue('');
  await previous.fill('R12: One manually entered requirement.');
  await preview.getByRole('button', { name: 'Review my requirements' }).click();
  await expect(previous).toBeFocused();
  await expect(previous).toHaveValue('R12: One manually entered requirement.');

  await preview.getByRole('button', { name: 'Other QA tools' }).click();
  await expect(page.getByRole('textbox', { name: 'Search task modules' })).toBeFocused();
});

test.describe('narrow desktop-independent Russian layout', () => {
  test.use({ viewport: { width: 360, height: 800 }, locale: 'ru-RU', colorScheme: 'dark' });

  test('the review and all its actions fit without a horizontal scroll bar', async ({ unlockedPage: page }) => {
    const preview = page.getByRole('region', { name: 'Изменились правила переноса доставки' });
    const start = preview.getByRole('button', { name: 'Разобрать свои требования' });
    await expect(start).toBeInViewport();
    await preview.getByRole('button', { name: /^R2 / }).click();
    await expect(preview.getByText('Заметка QA', { exact: true })).toBeVisible();
    const width = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, screen: innerWidth }));
    expect(width.content).toBeLessThanOrEqual(width.screen);
  });
});
