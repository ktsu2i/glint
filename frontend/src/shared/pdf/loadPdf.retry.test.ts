import { describe, expect, it, vi } from "vite-plus/test";

const worker = vi.hoisted(() => ({ attempts: 0 }));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs", () => {
  worker.attempts += 1;
  if (worker.attempts === 1) throw new Error("worker failed to load");
  return {};
});
vi.mock("pdfjs-dist", () => ({ TextLayer: class TextLayer {} }));

import { createPdfTextLayer } from "./loadPdf";

describe("loading PDF.js", () => {
  it("tries again after a failed load", async () => {
    const params = {} as Parameters<typeof createPdfTextLayer>[0];

    await expect(createPdfTextLayer(params)).rejects.toBeInstanceOf(Error);
    await expect(createPdfTextLayer(params)).resolves.toBeDefined();
    expect(worker.attempts).toBe(2);
  });
});
