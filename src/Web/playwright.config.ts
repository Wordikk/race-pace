import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5188'
const live = process.env.TEST_LIVE_API === '1'

export default defineConfig({
  testDir: './tests',
  testIgnore: process.env.TEST_LIVE_API === '1' ? [] : ['**/integration.spec.ts'],
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'mobile', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 800 } } }
  ],
  webServer: {
    command: live
      ? 'npm run build && npm run preview -- --host 127.0.0.1 --port 5188 --strictPort'
      : 'npm run dev -- --host 127.0.0.1 --port 5188 --strictPort --bypass-lock',
    url: baseURL,
    timeout: 180000
  }
})
