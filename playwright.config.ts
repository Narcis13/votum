import { defineConfig, devices } from "@playwright/test";

/**
 * E2E pe un server deja pornit (fiecare agent / CI își pornește propriul server):
 *   E2E_BASE_URL=http://localhost:3113 npx playwright test tests/e2e/<fișier>.spec.ts
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  // Mai mulți agenți pot rula teste în paralel pe același checkout: fiecare își poate alege directorul.
  outputDir: process.env.E2E_OUTPUT_DIR || "test-results",
  use: {
    baseURL: process.env.E2E_BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    locale: "ro-RO",
    timezoneId: "Europe/Bucharest",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
