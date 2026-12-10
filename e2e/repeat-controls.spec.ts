import { test, expect } from './setup';

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('a sidebar accordion really closes and opens again', async ({ unlockedPage: page }) => {
    const accordion = page.getByRole('button', { name: /Cloud Sync|Local backup/ });
    const save = page.getByRole('button', { name: 'Save local snapshot' });
    await expect(accordion).toHaveAttribute('aria-expanded', 'false');
    await expect(save).toBeHidden({ timeout: 2000 });
    for (let i = 0; i < 2; i++) {
      await accordion.click();
      await expect(save).toBeVisible();
      await accordion.click();
      await expect(save).toBeHidden();
    }
  });
});

test('undo and redo follow edits made directly in the editor', async ({ unlockedPage: page }) => {
  await page.getByRole('button', { name: 'Select task Test Plan', exact: true }).click();
  const editor = page.getByRole('textbox', { name: 'Task description input' });
  const undo = page.getByRole('button', { name: /^Undo/ });
  const redo = page.getByRole('button', { name: /^Redo/ });
  await editor.fill('First draft');
  await editor.fill('Second draft');
  await expect(undo).toBeEnabled({ timeout: 2000 });
  await undo.click();
  await expect(editor).toHaveValue('First draft');
  await redo.click();
  await expect(editor).toHaveValue('Second draft');
  await undo.click();
  await expect(editor).toHaveValue('First draft');
});

test('a screenshot can be attached, removed, and attached again', async ({ unlockedPage: page }) => {
  await page.getByRole('button', { name: 'Select task Screenshot', exact: true }).click();
  const image = { name: 'example.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4+PEjAAWqAtSTD7mmAAAAAElFTkSuQmCC', 'base64') };
  const preview = page.getByRole('img', { name: 'Screenshot preview' });
  for (let i = 0; i < 2; i++) {
    await page.locator('input[type=file][accept="image/*"]').setInputFiles(image);
    await expect(preview).toBeVisible({ timeout: 2500 });
    await page.getByRole('button', { name: 'Remove screenshot' }).click();
    await expect(preview).toBeHidden();
  }
});

test('disconnecting a repository returns the editor from Agent to Prompt', async ({ unlockedPage: page }) => {
  await page.route('https://api.github.com/repos/example/sample/contents/**', route => route.fulfill({
    json: [{ type: 'file', name: 'index.ts', path: 'index.ts', size: 24 }],
  }));
  await page.getByRole('button', { name: 'GitHub Repo', exact: true }).click();
  await page.getByRole('textbox', { name: 'GitHub repository URL' }).fill('example/sample');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  const disconnect = page.getByRole('button', { name: 'Disconnect codebase' });
  await expect(disconnect).toBeVisible();
  await page.getByRole('tab', { name: 'Agent', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Agent', exact: true })).toHaveAttribute('aria-selected', 'true');
  await disconnect.click();
  await page.getByRole('button', { name: 'GitHub Repo', exact: true }).click();
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Prompt', exact: true })).toHaveAttribute('aria-selected', 'true');
});

test('cancelled repository requests cannot reconnect after their late response', async ({ unlockedPage: page }) => {
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://api.github.com/repos/example/slow/contents/**', async route => {
    await response;
    await route.fulfill({ json: [{ type: 'file', name: 'index.ts', path: 'index.ts', size: 12 }] });
  });
  try {
    await page.getByRole('button', { name: 'GitHub Repo', exact: true }).click();
    await page.getByRole('textbox', { name: 'GitHub repository URL' }).fill('example/slow');
    const request = page.waitForRequest('https://api.github.com/repos/example/slow/contents/**');
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await request;
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();

    const completed = page.waitForResponse('https://api.github.com/repos/example/slow/contents/**');
    release();
    await completed;
    await page.getByRole('button', { name: 'GitHub Repo', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Disconnect codebase' })).toHaveCount(0);
  } finally {
    release();
  }
});
