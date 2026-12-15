import { defineConfig, devices } from "@playwright/test";
import { defineBddConfig } from "playwright-bdd";

// Scenarios in e2e/features/*.feature are turned into Playwright tests in .features-gen by bddgen.
const featuresDir = defineBddConfig({
  features: "e2e/features/*.feature",
  // The fixtures file is listed so bddgen finds the test instance that the steps extend.
  steps: ["e2e/steps/*.ts", "e2e/fixtures.ts"],
});

// WebKit is the engine closest to the app's WKWebView. The .e2e.ts suffix keeps Vitest away.
export default defineConfig({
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
  projects: [
    { name: "webkit", testDir: "e2e", testMatch: "**/*.e2e.ts", use: { browserName: "webkit" } },
    { name: "features", testDir: featuresDir, use: { browserName: "webkit" } },
  ],
});
