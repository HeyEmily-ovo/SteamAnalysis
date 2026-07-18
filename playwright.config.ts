import { defineConfig, devices } from '@playwright/test'

process.env.NO_PROXY = ['127.0.0.1', 'localhost', process.env.NO_PROXY]
  .filter(Boolean)
  .join(',')

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'msedge',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'desktop-1440',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }
    },
    {
      name: 'minimum-960',
      use: { ...devices['Desktop Chrome'], viewport: { width: 960, height: 640 } }
    }
  ],
  webServer: {
    command: 'npm run dev:renderer -- --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120000
  }
})
