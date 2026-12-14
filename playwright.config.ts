import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  outputDir: '.local/browser-tests',
  reporter: 'list',
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  use: {
    browserName: 'chromium',
    channel: process.env.CLASSROOM_BROWSER ?? 'chrome',
    launchOptions: { args: ['--disable-background-networking'] },
    locale: 'zh-CN',
    viewport: { width: 1280, height: 720 },
    actionTimeout: 6_000,
    screenshot: 'only-on-failure',
  },
})
