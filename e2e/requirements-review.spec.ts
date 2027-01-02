import { test, expect } from './setup';

test.use({ viewport: { width: 390, height: 844 }, colorScheme: 'dark', locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'] });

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


test('ID mode recovers damaged drafts without touching plain mode or newer saved data', async ({ unlockedPage: page }) => {
  const key = 'drafter-review-v1:standalone';
  const plainKey = 'drafter-review-text-v1:standalone';
  const damaged = '{bad ID draft';
  const plain = JSON.stringify({ version: 1, previous: '', next: 'Plain draft stays intact' });
  await page.evaluate(({ key, plainKey, damaged, plain }) => {
    localStorage.setItem(key, damaged);
    localStorage.setItem(plainKey, plain);
    localStorage.setItem('drafter-review-mode:standalone', 'plain');
  }, { key, plainKey, damaged, plain });
  await page.reload();
  await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
  const next = page.getByRole('textbox', { name: 'New requirements' });
  await expect(next).toHaveValue('Plain draft stays intact');
  await page.getByRole('button', { name: 'By ID', exact: true }).click();
  const warning = page.getByRole('alert').filter({ hasText: 'This draft could not be saved.' });
  const replace = warning.getByRole('button', { name: 'Replace damaged draft' });
  await expect(replace).toBeVisible();
  await page.evaluate(key => {
    const getItem = Storage.prototype.getItem;
    Storage.prototype.getItem = function (name) {
      if (name === key) {
        Storage.prototype.getItem = getItem;
        document.body.dataset.r29ReadFailure = 'observed';
        throw new DOMException('Synthetic read failure', 'SecurityError');
      }
      return getItem.call(this, name);
    };
  }, key);
  await warning.getByRole('button', { name: 'Load saved draft' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-r29-read-failure', 'observed');
  await expect(replace).toBeVisible();
  await next.fill('R1: Recovered ID draft');
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(damaged);
  await warning.getByRole('button', { name: 'Copy damaged saved data' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(damaged);
  await page.getByRole('button', { name: 'Open example' }).click();
  await expect(replace).toBeHidden();
  await page.getByRole('button', { name: 'Back to my draft' }).click();
  await expect(next).toHaveValue('R1: Recovered ID draft');
  page.once('dialog', dialog => dialog.dismiss());
  await replace.click();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(damaged);
  const newer = JSON.stringify({ version: 1, previous: '', next: 'R2: Newer ID draft', notes: '' });
  await page.evaluate(({ key, newer }) => localStorage.setItem(key, newer), { key, newer });
  page.once('dialog', dialog => dialog.accept());
  await replace.click();
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(newer);
  await warning.getByRole('button', { name: 'Load saved draft' }).click();
  await expect(next).toHaveValue('R2: Newer ID draft');
  await page.evaluate(({ key, damaged }) => localStorage.setItem(key, damaged), { key, damaged });
  await page.reload();
  await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
  await next.fill('R3: Recovered ID draft');
  page.once('dialog', dialog => dialog.accept());
  await replace.click();
  await expect(warning).toHaveCount(0);
  await page.reload();
  await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
  await expect(next).toHaveValue('R3: Recovered ID draft');
  await page.getByRole('button', { name: 'By text', exact: true }).click();
  await expect(next).toHaveValue('Plain draft stays intact');
  expect(await page.evaluate(key => localStorage.getItem(key), plainKey)).toBe(plain);
});
