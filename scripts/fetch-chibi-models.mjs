// Downloads the chibi-tts and chibi-yomi model files that Glint ships for reading Japanese aloud
// into frontend/public/chibi/, at the Hugging Face revision chibi-runtime's catalog pins, and
// checks each file's size and SHA-256 against that catalog.
// Run it after changing the chibi-runtime version: node scripts/fetch-chibi-models.mjs
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = join(root, "frontend/node_modules/chibi-runtime/js/catalog.mjs");
const { default: catalog } = await import(pathToFileURL(catalogPath).href);
const outputDir = join(root, "frontend/public/chibi");

// The files the reader loads: the int4 weights of both models and chibi-yomi's English word dictionary.
const wanted = [
  ["chibi-tts", "int4"],
  ["chibi-yomi", "int4"],
  ["chibi-yomi", "words"],
];

for (const [name, type] of wanted) {
  const model = catalog.models.find((entry) => entry.name === name);
  const file = model?.files.find((entry) => entry.type === type);
  if (!model?.revision || !file) {
    throw new Error(`chibi-runtime's catalog has no ${name} ${type} file`);
  }
  const url = `https://huggingface.co/${model.repository}/resolve/${model.revision}/${file.file}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${response.statusText}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (bytes.length !== file.size || sha256 !== file.sha256) {
    throw new Error(`${url} does not match chibi-runtime's catalog`);
  }
  const target = join(outputDir, name, file.file.split("/").pop());
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
  console.log(`${target} (${bytes.length} bytes)`);
}
