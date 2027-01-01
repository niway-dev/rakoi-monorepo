import { defineConfig, devices } from "@playwright/test";

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100);
const API_PORT = Number(process.env.E2E_API_PORT ?? 3101);

export default defineConfig({
  testDir: "./e2e",
  // From a CI runner with a slow connection to the test database, a sign-up
  // has taken just over 5 s.
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "auth-setup",
      testMatch: /auth\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Authenticated project — loads the session written by auth-setup.
      // storageState lives here (not in global `use`) so the setup project
      // starts from a clean context instead of trying to read a file that
      // does not exist yet on a fresh checkout.
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "./e2e/.auth/user.json" },
      dependencies: ["auth-setup"],
    },
  ],
  webServer: [
    {
      command: `bun run --cwd ../rakoi-api dev:test --port ${API_PORT}`,
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { PORT: String(API_PORT) },
    },
    {
      command: `bun run dev --port ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        PORT: String(WEB_PORT),
        VITE_SERVER_URL: `http://localhost:${API_PORT}`,
      },
    },
  ],
});
