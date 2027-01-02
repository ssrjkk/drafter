import JSZip from 'jszip';
import { test, expect } from './setup';

test('loads a real local ZIP through the dedicated worker and can disconnect', async ({ unlockedPage: page }) => {
  const external: string[] = [];
  const origin = new URL(page.url()).origin;
  await page.context().route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const zip = new JSZip();
  zip.file('src/example.ts', 'export const fixture = true;');
  await page.getByRole('button', { name: 'Local Files', exact: true }).click();
  await page.locator('input[type=file][accept=".zip"]').setInputFiles({
    name: 'synthetic.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }),
  });
  const disconnect = page.getByRole('button', { name: 'Disconnect codebase' });
  await expect(disconnect).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('synthetic', { exact: true })).toBeVisible();
  await disconnect.click();
  await expect(page.getByRole('button', { name: 'Local Files', exact: true })).toBeVisible();
  expect(external).toEqual([]);
});


test('reports a malformed local ZIP and accepts a subsequent valid archive', async ({ unlockedPage: page }) => {
  await page.getByRole('button', { name: 'Local Files', exact: true }).click();
  const upload = page.locator('input[type=file][accept=".zip"]');
  await upload.setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('not a zip') });
  await expect(page.getByText(/end of central directory/i)).toBeVisible({ timeout: 5000 });
  const zip = new JSZip();
  zip.file('readme.md', 'Synthetic local fixture');
  await upload.setInputFiles({ name: 'replacement.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) });
  await expect(page.getByRole('button', { name: 'Disconnect codebase' })).toBeVisible({ timeout: 5000 });
  await expect(page.getByText('replacement', { exact: true })).toBeVisible();
});
