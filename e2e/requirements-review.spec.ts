import { test, expect } from './setup';

test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', locale: 'en-US' });

test('review works without a model and the example cannot overwrite a working draft', async ({ unlockedPage: page }) => {
  const externalRequests: string[] = [];
  await page.route('**/*', route => {
    const request = new URL(route.request().url());
    if (request.origin === new URL(page.url()).origin) return route.continue();
    externalRequests.push(request.origin);
    return route.abort();
  });

  const toggle = page.getByRole('tab', { name: 'Compare requirements', exact: true });
  await toggle.focus();
  await toggle.press('Enter');
  await page.getByRole('button', { name: 'By ID', exact: true }).click();
  const previous = page.getByRole('textbox', { name: 'Previous requirements' });
  const next = page.getByRole('textbox', { name: 'New requirements' });
  const notes = page.getByRole('textbox', { name: 'QA notes (optional)' });
  await previous.fill('R8: Keep the old slot.\nR9: An old rule.');
  await next.fill('R8: Keep the old slot.\nR10: A new rule.');
  await notes.fill('R8: Check after reload.');
  const review = page.getByRole('region', { name: 'Compare requirements', exact: true });
  await expect(review.getByRole('button', { name: /^R8 Text unchanged$/ })).toBeVisible();
  await expect(review.getByRole('button', { name: /^R9 Requirement removed$/ })).toBeVisible();
  await expect(review.getByRole('button', { name: /^R10 New$/ })).toBeVisible();
  await review.getByRole('button', { name: /^R8 Text unchanged$/ }).click();
  await expect(page.getByText('Check after reload.', { exact: false }).last()).toBeVisible();

  await page.getByRole('button', { name: 'Open example' }).click();
  await expect(review.getByRole('button', { name: /^R1 Review again$/ })).toBeVisible();
  await notes.fill('R1: Demo-only correction.');
  await page.getByRole('button', { name: 'Back to my draft' }).click();
  await expect(notes).toHaveValue('R8: Check after reload.');

  await page.reload();
  await toggle.click();
  await expect(notes).toHaveValue('R8: Check after reload.');
  await expect(next).toHaveValue('R8: Keep the old slot.\nR10: A new rule.');
  await next.fill('R8: First.\nR8: Duplicate.');
  await expect(page.getByText(/Duplicate ID R8/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy review' })).toHaveCount(0);
  expect(externalRequests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
