import { test as base, type Page } from '@playwright/test';

const MASTER_PASSWORD = process.env.TEST_MASTER_PASSWORD || 'TestPass123!';

export async function unlockApp(page: Page) {
  const main = page.locator('main#main-content');
  const vault = page.locator('#master-password-title');
  await main.or(vault).first().waitFor({ state: 'visible', timeout: 30000 });
  if (await vault.isVisible()) {
    const dialog = page.getByRole('dialog');
    const passwords = dialog.locator('input[type="password"]');
    await passwords.first().fill(MASTER_PASSWORD);
    if (await passwords.nth(1).isVisible()) await passwords.nth(1).fill(MASTER_PASSWORD);
    await dialog.locator('button[type="submit"]').click();
  }
  await main.waitFor({ state: 'visible', timeout: 30000 });
}

export const test = base.extend<{ unlockedPage: Page }>({
  unlockedPage: async ({ page }, use) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await unlockApp(page);
    await use(page);
  },
});

export { expect } from '@playwright/test';
