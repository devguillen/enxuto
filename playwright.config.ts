import { defineConfig, devices } from '@playwright/test';

// Em máquina com Chrome instalado: PW_CHROME_PATH=/caminho/do/chrome npm run test:e2e
const executablePath = process.env.PW_CHROME_PATH || undefined;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    trace: 'retain-on-failure',
    launchOptions: { executablePath },
    acceptDownloads: true,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
      testIgnore: /celular\.spec\.ts/,
    },
    { name: 'celular', use: { ...devices['Pixel 7'] }, testMatch: /celular\.spec\.ts/ },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
