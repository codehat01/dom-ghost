import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "test/browser",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  timeout: 20_000,
  forbidOnly: !!process.env.CI,
  use: { baseURL: "http://127.0.0.1:4180" },
  webServer: { command: "npx vite --port 4180 --strictPort --host 127.0.0.1", url: "http://127.0.0.1:4180/test/browser/plain.html", reuseExistingServer: !process.env.CI },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } }
  ]
});
