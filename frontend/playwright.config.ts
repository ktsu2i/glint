import { defineConfig, devices } from "@playwright/test";

/*
 * End-to-end tests drive a server-mode build of Glint in WebKit, the engine
 * closest to the WKWebView the app runs in. Each test starts its own app on
 * empty data (see e2e/fixtures.ts). Files end in .e2e.ts so Vitest skips them.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/globalSetup.ts",
  fullyParallel: true,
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
