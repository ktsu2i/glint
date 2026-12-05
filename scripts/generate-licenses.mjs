// Writes the licenses of the third-party software bundled into Glint.app to one HTML file.
// Usage: node scripts/generate-licenses.mjs <output> [go build tags]
// Run it after `pnpm build`, which writes the frontend's bundled licenses to frontend/dist/.vite/licenses.json.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [output, tags = ""] = process.argv.slice(2);
if (!output) {
  console.error("Usage: node scripts/generate-licenses.mjs <output> [go build tags]");
  process.exit(1);
}

const licenseFilePattern = /^(licen[cs]e|copying|notice)/i;
const read = (path) => readFileSync(path, "utf8").trim();
const goModuleDir = (path) =>
  execFileSync("go", ["list", "-m", "-f", "{{.Dir}}", path], { cwd: root, encoding: "utf8" }).trim();

function frontendLicenses() {
  const metadata = join(root, "frontend/dist/.vite/licenses.json");
  if (!existsSync(metadata)) {
    throw new Error(`${metadata} is missing; run pnpm build first`);
  }
  // Packages that ship without a license file.
  const fallbacks = {
    // The runtime is published from the Wails repository under the same license.
    "@wailsio/runtime": () => read(join(goModuleDir("github.com/wailsapp/wails/v3"), "LICENSE")),
  };
  const packages = JSON.parse(readFileSync(metadata, "utf8")).map((pkg) => ({
    name: pkg.name,
    version: pkg.version,
    license: pkg.identifier,
    text: pkg.text?.trim() || fallbacks[pkg.name]?.(),
  }));

  // Code that bundled packages vendor or copy, which their own license does not cover.
  const pdfjsFonts = join(root, "frontend/node_modules/pdfjs-dist/standard_fonts");
  packages.push(
    {
      name: "zip.js (vendored by foliate-js)",
      license: "BSD-3-Clause",
      text: read(join(root, "build/licenses/zip.js.txt")),
    },
    {
      name: "fflate (vendored by foliate-js)",
      license: "MIT",
      text: read(join(root, "build/licenses/fflate.txt")),
    },
    {
      name: "PDF.js standard fonts: Foxit",
      text: read(join(pdfjsFonts, "LICENSE_FOXIT")),
    },
    {
      name: "PDF.js standard fonts: Liberation",
      text: read(join(pdfjsFonts, "LICENSE_LIBERATION")),
    },
  );
  return packages;
}

function goLicenses() {
  const modules = execFileSync(
    "go",
    [
      "list",
      "-deps",
      "-tags",
      tags,
      "-f",
      "{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Version}}\t{{.Dir}}{{end}}{{end}}",
      ".",
    ],
    { cwd: root, encoding: "utf8", env: { ...process.env, GOOS: "darwin", CGO_ENABLED: "1" } },
  );
  const seen = new Set();
  const packages = [];
  for (const line of modules.split("\n")) {
    const [name, version, dir] = line.split("\t");
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const files = readdirSync(dir)
      .filter((file) => licenseFilePattern.test(file))
      .sort();
    packages.push({ name, version, text: files.map((file) => read(join(dir, file))).join("\n\n") });
  }
  const goroot = execFileSync("go", ["env", "GOROOT"], { cwd: root, encoding: "utf8" }).trim();
  const goVersion = execFileSync("go", ["env", "GOVERSION"], { cwd: root, encoding: "utf8" }).trim();
  packages.push({ name: "Go standard library", version: goVersion, text: read(join(goroot, "LICENSE")) });
  return packages;
}

function nativeLicenses() {
  if (!tags.split(",").includes("sparkle")) return [];
  return [{ name: "Sparkle", license: "MIT", text: read(join(root, "build/licenses/Sparkle.txt")) }];
}

const sections = [
  ["Frontend", frontendLicenses()],
  ["Go", goLicenses()],
  ["Frameworks", nativeLicenses()],
];
const missing = sections.flatMap(([, packages]) => packages.filter((pkg) => !pkg.text).map((pkg) => pkg.name));
if (missing.length > 0) {
  throw new Error(`No license text found for: ${missing.join(", ")}`);
}

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// The macOS About panel shows Contents/Resources/Credits.html in its credits area.
const html = [
  '<!DOCTYPE html>',
  '<html><head><meta charset="utf-8"><style>',
  "body { font: 11px -apple-system, sans-serif; }",
  "h2 { font-size: 12px; margin: 16px 0 4px; }",
  "h3 { font-size: 11px; margin: 12px 0 4px; }",
  "pre { font: 10px ui-monospace, Menlo, monospace; white-space: pre-wrap; margin: 0; }",
  "</style></head><body>",
  "<p>Glint includes the following third-party software.</p>",
];
for (const [title, packages] of sections) {
  if (packages.length === 0) continue;
  html.push(`<h2>${escape(title)}</h2>`);
  for (const pkg of packages.sort((a, b) => a.name.localeCompare(b.name))) {
    const heading = [pkg.name, pkg.version].filter(Boolean).join(" ");
    html.push(`<h3>${escape(pkg.license ? `${heading} (${pkg.license})` : heading)}</h3>`);
    html.push(`<pre>${escape(pkg.text)}</pre>`);
  }
}
html.push("</body></html>", "");
writeFileSync(output, html.join("\n"));
