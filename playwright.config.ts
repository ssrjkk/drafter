import { defineConfig, devices } from '@playwright/test';

const testPagesArtifact = process.env.TEST_PAGES_ARTIFACT === '1';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : 2,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: testPagesArtifact ? 'http://127.0.0.1:5173' : 'http://localhost:5173',
    trace: 'on-first-retry',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: testPagesArtifact ? 'python3 scripts/serve-pages-ci.py' : 'npm run dev',
    url: testPagesArtifact ? 'http://127.0.0.1:5173/drafter/' : 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});
