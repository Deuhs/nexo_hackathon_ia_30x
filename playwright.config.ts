import { defineConfig, devices } from '@playwright/test'

const channel = process.env.PLAYWRIGHT_CHANNEL
const baseURL = 'http://127.0.0.1:5183'
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  use: { baseURL, trace: 'retain-on-failure', channel },
  webServer: [{
    command: 'npm run dev -- --port 5183 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_nexo_browser_test',
      VITE_BELO_READ: 'true',
      VITE_BELO_TEST_DESTINATIONS: 'true',
    },
  }, {
    command: 'npm run dev -- --port 5184 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:5184',
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', VITE_BELO_READ: 'false' },
  }],
  projects: [
    { name: 'PC', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'Móvil', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
})
