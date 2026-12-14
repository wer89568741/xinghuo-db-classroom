import { defineConfig } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  testDir: path.join(dir, 'tests'),
  testMatch: '**/*.spec.ts',
  outputDir: path.join(dir, 'test-results'),
  reporter: 'list',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  use: {
    browserName: 'chromium',
    channel: process.env.CLASSROOM_BROWSER ?? 'chrome',
    launchOptions: {
      args: ['--disable-background-networking', '--allow-file-access-from-files'],
    },
    locale: 'zh-CN',
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
  },
})
