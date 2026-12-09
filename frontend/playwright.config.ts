import { defineConfig, devices } from "@playwright/test";

// WebKit is the engine closest to the app's WKWebView. The .e2e.ts suffix keeps Vitest away.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/globalSetup.ts",
  fullyParallel: true,
  // The default (half the cores) gives 2 workers on CI runners. Tests mostly wait on app
  // restarts and async saves rather than the CPU, so more workers still shorten the run.
  ...(process.env["CI"] === undefined ? {} : { workers: 4 }),
  forbidOnly: process.env["CI"] !== undefined,
  retries: 0,
  // On GitHub Actions, failures are also annotated on the pull request.
  reporter: [
    ...(process.env["GITHUB_ACTIONS"] === "true" ? [["github"] as const] : []),
    ["list"],
    ["html", { open: "never" }],
  ],
  use: {
    ...devices["Desktop Safari"],
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "webkit", use: { browserName: "webkit" } }],
});
