import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const BASE_URL = process.env['E2E_BASE_URL'] ?? 'http://localhost:8080'

if (process.env.E2E_MOCK_SERVER === '1') {
  const target = new URL(BASE_URL)
  if (!['http://localhost:8080', 'http://127.0.0.1:8080'].includes(target.origin) ||
      target.pathname !== '/' || target.search || target.hash || target.username || target.password) {
    throw new Error('Synthetic E2E preview must use the fresh loopback fixture on port 8080')
  }
}

/**
 * Some environments ship a preinstalled Chromium instead of the browser build
 * Playwright downloads. Reuse it when present so `playwright test` runs without
 * a separate `playwright install` step.
 */
const CHROMIUM_PATHS = [
  process.env['PLAYWRIGHT_CHROMIUM_PATH'],
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/opt/ms-playwright/chromium-1194/chrome-linux/chrome',
  '/bin/chromium',
].filter((p): p is string => Boolean(p))
const executablePath = CHROMIUM_PATHS.find((p) => existsSync(p))


/**
 * E2E specs live in `e2e/` and use the `.e2e.ts` suffix so vitest (which owns
 * `tests/**.test.ts`) never picks them up.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  webServer: process.env.E2E_MOCK_SERVER === '1' ? {
    command: 'node --import ./scripts/e2e-mocks.mjs .output/server/index.mjs',
    url: BASE_URL,
    reuseExistingServer: false,
    env: { PORT: '8080', HOST: '127.0.0.1' },
    timeout: 30000,
  } : undefined,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'ar',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
})
