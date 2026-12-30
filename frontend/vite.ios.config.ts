// Builds what the iOS app takes from the frontend into ios/web: the EPUB page
// (ios/index.html) and the interface strings as JSON, so both apps share them.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Plugin } from "vite-plus";
import { defineConfig } from "vite-plus";
import { contentSecurityPolicyPlugin, foliateWithoutPdfPlugin } from "./vite.config";

function localesPlugin(): Plugin {
  return {
    name: "ios-locales",
    async generateBundle() {
      // A computed path keeps src, which tsconfig.json covers, out of this file's project.
      const sources = ["en", "ja"].map(async (name) => {
        const file = resolve(import.meta.dirname, `src/shared/i18n/locales/${name}.ts`);
        const module: unknown = await import(pathToFileURL(file).href);
        if (typeof module !== "object" || module === null) {
          throw new TypeError(`${file} has no strings`);
        }
        const strings: unknown = Reflect.get(module, name);
        return { name, source: JSON.stringify(strings) };
      });
      for (const { name, source } of await Promise.all(sources)) {
        this.emitFile({ type: "asset", fileName: `locales/${name}.json`, source });
      }
    },
  };
}

export default defineConfig({
  root: resolve(import.meta.dirname, "ios"),
  base: "./",
  plugins: [foliateWithoutPdfPlugin(), contentSecurityPolicyPlugin(), localesPlugin()],
  clearScreen: false,
  build: {
    outDir: resolve(import.meta.dirname, "../ios/web"),
    emptyOutDir: true,
    target: "safari26",
    modulePreload: { polyfill: false },
  },
});
