import { defineConfig } from '@playwright/test'

// Local working material in docs/briefs. Keep it separate from the seeded application suite.
export default defineConfig({
  testDir: './programme',
  outputDir: 'test-results/programme',
  fullyParallel: true,
  workers: 6,
  forbidOnly: true,
  timeout: 60000,
  expect: { timeout: 5000 },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/programme', open: 'never' }]],
  use: {
    browserName: 'chromium',
    offline: true,
    locale: 'en-US',
    timezoneId: 'Europe/Warsaw',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10000,
  },
  projects: [
    { name: 'desktop', use: { isMobile: false, viewport: { width: 1366, height: 900 } } },
    {
      name: 'mobile',
      use: { isMobile: true, hasTouch: true, viewport: { width: 360, height: 820 } },
    },
  ],
})
