import { defineConfig } from '@playwright/test';
const baseURL = 'http://localhost:3000';
const reuseExistingServer = !process.env.CI;
export default defineConfig({
  outputDir: './.turbo/test-results',
  testDir: './e2e',
  timeout: 120000,
  expect: { timeout: 12000 },
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.PARKOS_E2E_CHANNEL === 'chrome' ? 'chrome' : undefined,
    trace: process.env.CI !== undefined ? 'retain-on-failure' : 'off',
    screenshot: process.env.CI !== undefined ? 'only-on-failure' : 'off',
  },
  webServer: [
    {
      command: 'node local.mjs api',
      url: 'http://127.0.0.1:3001/health',
      reuseExistingServer,
    },
    { command: 'node local.mjs web', url: baseURL, reuseExistingServer },
  ].map((server) => ({
    ...server,
    gracefulShutdown: { signal: 'SIGTERM' as const, timeout: 10000 },
  })),
});
