import { expect, test } from './setup';

test.use({ viewport: { width: 360, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], locale: 'en-US' });

test('compares ordinary text locally and keeps both modes separate after reload', async ({ unlockedPage: page }) => {
  const externalRequests: string[] = [];
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === new URL(page.url()).origin) return route.continue();
    externalRequests.push(route.request().url());
    return route.abort();
  });
  await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
  const textMode = page.getByRole('button', { name: 'By text', exact: true });
  const idMode = page.getByRole('button', { name: 'By ID', exact: true });
  await expect(textMode).toHaveAttribute('aria-pressed', 'true');
  const previous = page.getByRole('textbox', { name: 'Previous requirements', exact: true });
  const next = page.getByRole('textbox', { name: 'New requirements', exact: true });
  const oldText = 'Дата доставки сохраняется.\n\nПеренос до 18:00.';
  const newText = 'Дата доставки сохраняется.\nПеренос до 19:00.';
  await previous.fill(oldText);
  await next.fill(newText);

  const changes = page.getByRole('region', { name: 'Line changes', exact: true });
  await expect(changes.getByText('Added: 1 · Removed: 1')).toBeVisible();
  await expect(changes.getByText('Перенос до 18:00.', { exact: true })).toBeVisible();
  await expect(changes.getByText('Перенос до 19:00.', { exact: true })).toBeVisible();
  await expect(changes.getByText('Дата доставки сохраняется.', { exact: true })).toHaveCount(0);
  await changes.getByRole('button', { name: 'Show unchanged lines' }).click();
  await expect(changes.getByText('Дата доставки сохраняется.', { exact: true })).toBeVisible();
  await changes.getByRole('button', { name: 'Copy changes' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('−3 Перенос до 18:00.\n+2 Перенос до 19:00.');

  await next.evaluate(element => {
    const data = new DataTransfer();
    data.setData('text/plain', 'X'.repeat(12_001));
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole('alert').filter({ hasText: 'Nothing was pasted.' })).toBeVisible();
  await expect(next).toHaveValue(newText);

  await idMode.click();
  await expect(previous).toHaveValue('');
  await previous.fill('R4: Прежнее правило.');
  await next.fill('R4: Новое правило.');
  await expect(page.getByRole('button', { name: 'R4 Review again' })).toBeVisible();
  await textMode.click();
  await expect(previous).toHaveValue(oldText);
  await page.reload();
  await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
  await expect(textMode).toHaveAttribute('aria-pressed', 'true');
  await expect(next).toHaveValue(newText);
  await idMode.click();
  await expect(previous).toHaveValue('R4: Прежнее правило.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(externalRequests).toEqual([]);
});

test('updates a clean comparison from another tab without replacing unsaved inputs', async ({ unlockedPage: page }) => {
  const key = 'drafter-review-text-v1:standalone';
  await page.getByRole('tab', { name: 'Compare requirements', exact: true }).click();
  const previous = page.getByRole('textbox', { name: 'Previous requirements', exact: true });
  const next = page.getByRole('textbox', { name: 'New requirements', exact: true });
  await previous.fill('First saved draft');

  const peer = await page.context().newPage();
  const peerUrl = new URL('/__draft-test-peer', page.url()).href;
  await peer.route(peerUrl, route => route.fulfill({ contentType: 'text/html', body: '<title>Second tab</title>' }));
  await peer.goto(peerUrl);
  const setPeerDraft = (text: string) => peer.evaluate(({ key, text }) => {
    localStorage.setItem(key, JSON.stringify({ version: 1, previous: 'First saved draft', next: text }));
  }, { key, text });

  await setPeerDraft('Update from the second tab');
  await expect(next).toHaveValue('Update from the second tab');

  await page.evaluate(key => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = setItem;
        throw new DOMException('Storage fixture rejected the write', 'QuotaExceededError');
      }
      setItem.call(this, name, value);
    };
    window.addEventListener('storage', event => {
      if (event.key === key) document.body.dataset.fixtureStorageEvent = 'received';
    });
  }, key);
  await next.fill('Unsaved text in the first tab');
  const warning = page.getByRole('alert').filter({ hasText: 'This draft could not be saved.' });
  await expect(warning).toBeVisible();

  await setPeerDraft('Newer copy from the second tab');
  await expect(page.locator('body')).toHaveAttribute('data-fixture-storage-event', 'received');
  await expect(next).toHaveValue('Unsaved text in the first tab');
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Load saved draft' }).click();
  await expect(next).toHaveValue('Newer copy from the second tab');
  await expect(warning).toHaveCount(0);
  await peer.close();
});
