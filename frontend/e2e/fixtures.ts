import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test as base } from "@playwright/test";
import { binaryPath } from "./binary";
import { GlintApp } from "./glintApp";

type Fixtures = {
  /** A fresh Glint on empty data, with the page already showing it. */
  glint: GlintApp;
};

export const test = base.extend<Fixtures>({
  glint: async ({ page }, provide, testInfo) => {
    const logPath = testInfo.outputPath("app.log");
    const app = await GlintApp.start(binaryPath, logPath);
    try {
      await page.goto(`${app.url}/`);
      await provide(app);
    } finally {
      await app.dispose();
      if (testInfo.status !== testInfo.expectedStatus && existsSync(logPath)) {
        await testInfo.attach("app.log", { path: logPath, contentType: "text/plain" });
      }
    }
  },
});

export { expect } from "@playwright/test";

/** Absolute path of a committed fixture in frontend/testdata. */
export function fixture(name: string): string {
  return fileURLToPath(new URL(`../testdata/${name}`, import.meta.url));
}
