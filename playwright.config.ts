import { defineConfig, devices } from "@playwright/test";

const port = 3210;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  use: { baseURL: `http://localhost:${port}`, locale: "es-CO", launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"] } },
    { name: "teléfono", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npm run start -- --port ${port}`,
    port,
    env: { LOCAL_DB_DIR: `test-results/db-${Date.now()}`, INSECURE_COOKIES: "1" },
  },
});
