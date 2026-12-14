import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  testDir: path.resolve(here, 'tests'),
  testMatch: '**/*.spec.ts',
  outputDir: path.resolve(here, '.playwright-output'),
  reporter: 'list',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  use: {
    browserName: 'chromium',
    channel: process.env.CLASSROOM_BROWSER ?? 'chrome',
    launchOptions: { args: ['--disable-background-networking'] },
    locale: 'zh-CN',
    viewport: { width: 1280, height: 720 },
    actionTimeout: 6_000,
    screenshot: 'only-on-failure',
    baseURL: 'http://127.0.0.1:4179',
  },
  webServer: {
    command: 'node tests/server.mjs 4179',
    cwd: here,
    url: 'http://127.0.0.1:4179/',
    reuseExistingServer: false,
    timeout: 15_000,
  },
})
