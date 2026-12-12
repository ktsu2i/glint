// Renders the gallery app icons for the Dock and Finder. The SVGs in
// frontend/src/features/settings/appicons/gallery are the source: the settings
// show them as they are, and this script draws each one on the macOS icon grid
// with WebKit and saves it as HEIC in internal/app/appicons. HEIC keeps the
// alpha channel at a fraction of the size of PNG, which matters for the
// textured icons.
// Run from frontend/ on macOS (it needs sips): node ../scripts/generate-app-icons.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(root, "frontend/package.json"));
const { webkit } = require("@playwright/test");

const sources = resolve(root, "frontend/src/features/settings/appicons/gallery");
const output = resolve(root, "internal/app/appicons");
const SIZE = 1024;
// The macOS icon grid: an 824 px tile centered on a 1024 px canvas.
const TILE = 824;
const QUALITY = "80";

/** A superellipse close to the continuous corners of macOS icons. */
function squircle(points = 240, exponent = 5) {
  const coords = [];
  for (let i = 0; i < points; i++) {
    const angle = (2 * Math.PI * i) / points;
    const x = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** (2 / exponent);
    const y = Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** (2 / exponent);
    coords.push(`${(50 + 50 * x).toFixed(3)}% ${(50 + 50 * y).toFixed(3)}%`);
  }
  return `polygon(${coords.join(", ")})`;
}

/** Squares off the tile so the squircle alone shapes its corners. */
function prepare(svg) {
  return svg
    .replaceAll('width="120" height="120" rx="27"', 'width="120" height="120"')
    .replace(/width="\d+" height="\d+"/, `width="${TILE}" height="${TILE}"`);
}

const scratch = mkdtempSync(join(tmpdir(), "glint-icons-"));
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
const inset = (SIZE - TILE) / 2;
const files = readdirSync(sources).filter((name) => name.endsWith(".svg"));
try {
  for (const file of files) {
    const name = basename(file, ".svg");
    const png = join(scratch, `${name}.png`);
    const svg = prepare(readFileSync(resolve(sources, file), "utf8"));
    await page.setContent(
      `<html><body style="margin:0;background:transparent"><div style="position:absolute;left:${inset}px;top:${inset}px;width:${TILE}px;height:${TILE}px;line-height:0;clip-path:${squircle()}">${svg}</div></body></html>`,
    );
    await page.screenshot({ path: png, omitBackground: true });
    execFileSync("sips", ["-s", "format", "heic", "-s", "formatOptions", QUALITY, png, "--out", resolve(output, `${name}.heic`)], {
      stdio: "ignore",
    });
  }
} finally {
  await browser.close();
  rmSync(scratch, { recursive: true, force: true });
}
console.log(`Rendered ${files.length} icons into ${output}.`);
