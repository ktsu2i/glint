import { createReadStream, copyFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite-plus";
import react from "@vitejs/plugin-react";
import { defineConfig, lazyPlugins } from "vite-plus";

const require = createRequire(import.meta.url);
const pdfjsDir = resolve(require.resolve("pdfjs-dist/package.json"), "..");
const cmapsSrc = join(pdfjsDir, "cmaps");
const standardFontsSrc = join(pdfjsDir, "standard_fonts");

const mimeMap: Record<string, string> = {
  ".bcmap": "application/octet-stream",
  ".pfb": "application/octet-stream",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
};

function copyDir(src: string, dest: string) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    const sourcePath = join(src, entry);
    const targetPath = join(dest, entry);
    if (statSync(sourcePath).isDirectory()) {
      copyDir(sourcePath, targetPath);
    } else {
      copyFileSync(sourcePath, targetPath);
    }
  }
}

function serveFolder(urlPrefix: string, dir: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url === undefined || !req.url.startsWith(urlPrefix)) {
      next();
      return;
    }
    const relative = decodeURIComponent(req.url.slice(urlPrefix.length).split("?")[0] ?? "");
    const target = resolve(dir, `.${relative.startsWith("/") ? relative : `/${relative}`}`);
    if (!target.startsWith(dir)) {
      next();
      return;
    }
    try {
      if (!statSync(target).isFile()) {
        next();
        return;
      }
    } catch {
      next();
      return;
    }
    res.setHeader("Content-Type", mimeMap[extname(target)] ?? "application/octet-stream");
    createReadStream(target).pipe(res);
  };
}

function pdfjsAssetsPlugin(): Plugin {
  let isBuild = false;
  let outDir = "dist";
  return {
    name: "pdfjs-assets",
    configResolved(config) {
      isBuild = config.command === "build";
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use(serveFolder("/pdfjs/cmaps/", cmapsSrc));
      server.middlewares.use(serveFolder("/pdfjs/standard_fonts/", standardFontsSrc));
    },
    closeBundle() {
      if (!isBuild) {
        return;
      }
      const absoluteOut = resolve(outDir);
      copyDir(cmapsSrc, join(absoluteOut, "pdfjs/cmaps"));
      copyDir(standardFontsSrc, join(absoluteOut, "pdfjs/standard_fonts"));
    },
  };
}

// Stub out foliate-js's PDF support, which bundles its own PDF.js.
function foliateWithoutPdfPlugin(): Plugin {
  const stubId = "\0foliate-pdf-stub";
  return {
    name: "foliate-without-pdf",
    enforce: "pre",
    resolveId(source, importer) {
      if (source === "./pdf.js" && importer?.includes("/foliate-js/") === true) {
        return stubId;
      }
      return null;
    },
    load(id) {
      if (id === stubId) {
        return 'export const makePDF = () => { throw new Error("PDF is read by the PDF reader"); };';
      }
      return null;
    },
  };
}

/*
 * EPUB frames must allow scripts for WebKit, so this CSP, inherited by their
 * blob: documents, is what blocks a book's scripts. Builds only: the dev server
 * needs inline scripts.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' blob:",
  "img-src 'self' data: blob:",
  "font-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "frame-src 'self' blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

function contentSecurityPolicyPlugin(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml() {
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: contentSecurityPolicy },
          injectTo: "head-prepend",
        },
      ];
    },
  };
}

export default defineConfig({
  fmt: {
    printWidth: 100,
    ignorePatterns: ["pnpm-lock.yaml", "bindings/", "dist/", "coverage/", "testdata/"],
  },
  lint: {
    plugins: [
      "eslint",
      "typescript",
      "unicorn",
      "oxc",
      "react",
      "jsx-a11y",
      "import",
      "promise",
      "vitest",
    ],
    categories: {
      correctness: "error",
      suspicious: "error",
      perf: "error",
      pedantic: "error",
    },
    rules: {
      "eslint/eqeqeq": "error",
      "eslint/no-console": [
        "error",
        {
          allow: ["warn", "error"],
        },
      ],
      "eslint/no-param-reassign": "error",
      "eslint/no-var": "error",
      "eslint/prefer-const": "error",
      "eslint/no-useless-rename": "error",
      "eslint/object-shorthand": "error",
      "eslint/prefer-template": "error",
      "typescript/consistent-type-imports": "error",
      "typescript/consistent-type-definitions": ["error", "type"],
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/no-floating-promises": "error",
      "typescript/strict-boolean-expressions": [
        "error",
        {
          allowNullableString: true,
        },
      ],
      "typescript/prefer-nullish-coalescing": [
        "error",
        {
          ignorePrimitives: {
            string: true,
          },
        },
      ],
      "typescript/switch-exhaustiveness-check": "error",
      "typescript/prefer-optional-chain": "error",
      "typescript/no-confusing-void-expression": [
        "error",
        {
          ignoreArrowShorthand: true,
        },
      ],
      "import/no-cycle": "error",
      "import/no-duplicates": "error",
      "import/no-self-import": "error",
      "import/first": "error",
      "eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/bindings/**"],
              message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
            },
          ],
        },
      ],
      "import/no-unassigned-import": [
        "error",
        {
          allow: [
            "**/*.css",
            "@testing-library/**",
            "./pdfPolyfills",
            "pdfjs-dist/build/pdf.worker.min.mjs",
          ],
        },
      ],
      "react/self-closing-comp": "error",
      "react/jsx-boolean-value": "error",
      "react/jsx-curly-brace-presence": "error",
      "react/jsx-fragments": "error",
      "react/no-unknown-property": "error",
      "vitest/no-focused-tests": "error",
      "vitest/no-disabled-tests": "error",
      "react/react-in-jsx-scope": "off",
      "typescript/prefer-readonly-parameter-types": "off",
      "typescript/consistent-return": "off",
      "unicorn/no-immediate-mutation": "off",
      "eslint/max-lines": "off",
      "eslint/max-lines-per-function": "off",
      "eslint/no-inline-comments": "off",
      "eslint/require-await": "off",
      "eslint/no-negated-condition": "off",
      "eslint/require-unicode-regexp": "off",
      "import/max-dependencies": "off",
      "jsx-a11y/prefer-tag-over-role": "off",
      "unicorn/require-module-specifiers": "off",
      "unicorn/no-useless-undefined": [
        "error",
        {
          checkArguments: false,
        },
      ],
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    ignorePatterns: ["bindings/", "dist/", "coverage/"],
    overrides: [
      {
        files: ["src/shared/pdf/pdfPolyfills.ts"],
        rules: {
          "eslint/no-extend-native": "off",
          "typescript/consistent-type-definitions": "off",
          "typescript/no-unsafe-type-assertion": "off",
          "unicorn/consistent-function-scoping": "off",
        },
      },
      {
        files: ["src/shared/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: ["**/features/**", "../app/**", "../../app/**", "../../../app/**"],
                  message: "src/shared must not import src/features or src/app.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/library/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: [
                    "../reader",
                    "../reader/**",
                    "../../reader",
                    "../../reader/**",
                    "**/features/reader",
                    "**/features/reader/**",
                    "../settings",
                    "../settings/**",
                    "../../settings",
                    "../../settings/**",
                    "**/features/settings",
                    "**/features/settings/**",
                  ],
                  message:
                    "A feature must not import another feature; move what they share to src/shared.",
                },
                {
                  group: ["**/app/App", "../../app/**", "../../../app/**"],
                  message: "A feature must not import src/app.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/reader/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: [
                    "../library",
                    "../library/**",
                    "../../library",
                    "../../library/**",
                    "**/features/library",
                    "**/features/library/**",
                    "../settings",
                    "../settings/**",
                    "../../settings",
                    "../../settings/**",
                    "**/features/settings",
                    "**/features/settings/**",
                  ],
                  message:
                    "A feature must not import another feature; move what they share to src/shared.",
                },
                {
                  group: ["**/app/App", "../../app/**", "../../../app/**"],
                  message: "A feature must not import src/app.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/settings/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: [
                    "../library",
                    "../library/**",
                    "../../library",
                    "../../library/**",
                    "**/features/library",
                    "**/features/library/**",
                    "../reader",
                    "../reader/**",
                    "../../reader",
                    "../../reader/**",
                    "**/features/reader",
                    "**/features/reader/**",
                  ],
                  message:
                    "A feature must not import another feature; move what they share to src/shared.",
                },
                {
                  group: ["**/app/App", "../../app/**", "../../../app/**"],
                  message: "A feature must not import src/app.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/reader/common/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: [
                    "../library",
                    "../library/**",
                    "../../library",
                    "../../library/**",
                    "**/features/library",
                    "**/features/library/**",
                    "../settings",
                    "../settings/**",
                    "../../settings",
                    "../../settings/**",
                    "**/features/settings",
                    "**/features/settings/**",
                  ],
                  message:
                    "A feature must not import another feature; move what they share to src/shared.",
                },
                {
                  group: ["**/app/App", "../../app/**", "../../../app/**"],
                  message: "A feature must not import src/app.",
                },
                {
                  group: ["../pdf", "../pdf/**", "../epub", "../epub/**"],
                  message:
                    "reader/common is shared by both readers and must not import pdf or epub.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/reader/pdf/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: [
                    "../library",
                    "../library/**",
                    "../../library",
                    "../../library/**",
                    "**/features/library",
                    "**/features/library/**",
                    "../settings",
                    "../settings/**",
                    "../../settings",
                    "../../settings/**",
                    "**/features/settings",
                    "**/features/settings/**",
                  ],
                  message:
                    "A feature must not import another feature; move what they share to src/shared.",
                },
                {
                  group: ["**/app/App", "../../app/**", "../../../app/**"],
                  message: "A feature must not import src/app.",
                },
                {
                  group: ["../epub", "../epub/**"],
                  message:
                    "The PDF reader must not import the EPUB reader; share through reader/common.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/reader/epub/**"],
        rules: {
          "eslint/no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["**/bindings/**"],
                  message: "Call Wails bindings through the api.ts of a feature or src/shared/api.",
                },
                {
                  group: [
                    "../library",
                    "../library/**",
                    "../../library",
                    "../../library/**",
                    "**/features/library",
                    "**/features/library/**",
                    "../settings",
                    "../settings/**",
                    "../../settings",
                    "../../settings/**",
                    "**/features/settings",
                    "**/features/settings/**",
                  ],
                  message:
                    "A feature must not import another feature; move what they share to src/shared.",
                },
                {
                  group: ["**/app/App", "../../app/**", "../../../app/**"],
                  message: "A feature must not import src/app.",
                },
                {
                  group: ["../pdf", "../pdf/**"],
                  message:
                    "The EPUB reader must not import the PDF reader; share through reader/common.",
                },
              ],
            },
          ],
        },
      },
      {
        files: ["src/features/*/api.ts", "src/shared/api/*.ts"],
        rules: {
          "eslint/no-restricted-imports": "off",
          "typescript/no-unsafe-type-assertion": "off",
        },
      },
      {
        files: ["**/*.test.{ts,tsx}", "src/test/**"],
        rules: {
          "import/first": "off",
          "oxc/no-map-spread": "off",
          "eslint/max-classes-per-file": "off",
          "eslint/no-extend-native": "off",
          "typescript/no-extraneous-class": "off",
          "typescript/no-non-null-assertion": "off",
          "vitest/no-conditional-in-test": "off",
          "typescript/no-unsafe-type-assertion": "off",
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-class-instance-assignment": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-return": "off",
          "typescript/require-await": "off",
          "typescript/strict-void-return": "off",
          "typescript/unbound-method": "off",
          "vitest/require-mock-type-parameters": "off",
        },
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: "vite-plus",
        specifier: "vite-plus/oxlint-plugin",
      },
    ],
  },
  plugins: lazyPlugins(() => [
    react(),
    pdfjsAssetsPlugin(),
    foliateWithoutPdfPlugin(),
    contentSecurityPolicyPlugin(),
  ]),
  clearScreen: false,
  build: {
    // PDF.js's prebuilt worker (about 1.2 MB) cannot be split.
    chunkSizeWarningLimit: 1300,
    // Bundled dependency licenses, collected into the app by scripts/generate-licenses.mjs.
    license: { fileName: ".vite/licenses.json" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts", "src/**/*.test.{ts,tsx}", "src/test/**"],
      thresholds: { 100: true },
      reporter: ["text", "json-summary", "html", ["lcov", { projectRoot: ".." }]],
    },
  },
  server: {
    // Wails proxies to 127.0.0.1; "localhost" can resolve to ::1 alone.
    host: "127.0.0.1",
    strictPort: true,
  },
});
