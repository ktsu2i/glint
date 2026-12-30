// Renders the app icons for iOS from the SVGs the desktop settings show. iOS rounds the
// corners itself, so each icon fills its whole square. Writes the asset catalog
// ios/Glint/Icons.xcassets: an app icon and a small preview for each SVG.
// Run with: mise run ios:prepare
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(root, "frontend/package.json"));
const { webkit } = require("@playwright/test");

const sources = resolve(root, "frontend/src/features/settings/appicons");
const catalog = resolve(root, "ios/Glint/Icons.xcassets");
const SIZE = 1024;
const PREVIEW = 228;
const STANDARD = "evergreen";
const info = { author: "xcode", version: 1 };

/** Makes the tile fill the image: crops the basic icons' margin and squares the corners. */
function fill(svg, isBasic) {
  const sized = svg.replace(/width="\d+" height="\d+"/, `width="${SIZE}" height="${SIZE}"`);
  if (!isBasic) {
    return sized.replaceAll('width="120" height="120" rx="27"', 'width="120" height="120"');
  }
  return sized.replace('viewBox="0 0 1024 1024"', 'viewBox="100 100 824 824"');
}

/** The color behind a basic icon's rounded tile, for its corners. */
function background(svg) {
  return /<path d="M100 285[^>]*fill="(#[0-9A-Fa-f]{6})"/.exec(svg)?.[1] ?? "#ffffff";
}

function write(directory, image, contents) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "icon.png"), image);
  writeFileSync(join(directory, "Contents.json"), `${JSON.stringify(contents, null, 2)}\n`);
}

const icons = [
  ...readdirSync(sources).map((file) => ({ file, isBasic: true })),
  ...readdirSync(join(sources, "gallery")).map((file) => ({ file: `gallery/${file}`, isBasic: false })),
].filter(({ file }) => file.endsWith(".svg"));

rmSync(catalog, { recursive: true, force: true });
mkdirSync(catalog, { recursive: true });
writeFileSync(join(catalog, "Contents.json"), `${JSON.stringify({ info }, null, 2)}\n`);

const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
  const small = await browser.newPage({ viewport: { width: PREVIEW, height: PREVIEW } });
  for (const { file, isBasic } of icons) {
    const name = basename(file, ".svg");
    const svg = readFileSync(join(sources, file), "utf8");
    const color = isBasic ? background(svg) : "#000000";
    await page.setContent(
      `<body style="margin:0;line-height:0;background:${color}">${fill(svg, isBasic)}</body>`,
    );
    const icon = await page.screenshot();
    write(join(catalog, `${name === STANDARD ? "AppIcon" : `Icon-${name}`}.appiconset`), icon, {
      images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
      info,
    });
    await small.setContent(
      `<body style="margin:0"><img width="${PREVIEW}" src="data:image/png;base64,${icon.toString("base64")}"></body>`,
    );
    await small.locator("img").evaluate((image) => image.decode());
    write(join(catalog, `Preview-${name}.imageset`), await small.screenshot(), {
      images: [{ filename: "icon.png", idiom: "universal", scale: "3x" }],
      info,
    });
  }
} finally {
  await browser.close();
}
console.log(`Rendered ${icons.length} icons into ${catalog}.`);
