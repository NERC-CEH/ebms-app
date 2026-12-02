import { defineConfig, devices } from '@playwright/test';

// Keep tests isolated from an app already running on the dev server port.
const port = 8154;
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './test',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Concurrent browser contexts compete during SQLite setup and reloads.
  workers: process.env.CI ? 1 : 2,
  use: {
    baseURL,
    permissions: ['geolocation'],
    geolocation: { latitude: 51.5, longitude: -0.12 },
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
  ],
  webServer: {
    command: `webpack serve --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
  },
});
