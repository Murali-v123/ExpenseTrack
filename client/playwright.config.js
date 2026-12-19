import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 90000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5175',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'node ../server/scripts/e2e-server.js',
      port: 5055,
      timeout: 60000,
      reuseExistingServer: false,
    },
    {
      command: 'npx vite --port 5175 --strictPort',
      port: 5175,
      timeout: 30000,
      reuseExistingServer: false,
      env: {
        VITE_PROXY_TARGET: 'http://127.0.0.1:5055',
      },
    },
  ],
});
