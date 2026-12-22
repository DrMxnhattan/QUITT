import { defineConfig, devices } from "@playwright/test";

const database = (name: string) => `test-results/db-${name}-${Date.now()}`;

export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  use: { baseURL: "http://localhost:3210", locale: "es-CO", launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"] } },
    { name: "teléfono", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    { command: "npm run start -- --port 3210", port: 3210, env: { LOCAL_DB_DIR: database("sin-correo"), INSECURE_COOKIES: "1" } },
    // The same application, able to send emails to a server that only keeps them.
    {
      command: "npm run start -- --port 3211", port: 3211,
      env: {
        LOCAL_DB_DIR: database("con-correo"), INSECURE_COOKIES: "1", APP_URL: "http://localhost:3211",
        BREVO_API_KEY: "prueba", EMAIL_FROM: "quitt@ejemplo.com", EMAIL_API_URL: "http://localhost:3212",
      },
    },
    { command: "node e2e/correo-falso.mjs", port: 3212 },
  ],
});
