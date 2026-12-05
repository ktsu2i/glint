import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import generatedReaderPdf from "../../../testdata/generated-reader.pdf?raw";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  createPdfLoadingTask,
  createPdfTextLayer,
  extractPdfPage,
  loadPdfOutline,
} from "./loadPdf";

function createOnePagePdf(): Uint8Array {
  const encoder = new TextEncoder();
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 4 0 R >>\nendobj\n",
    "4 0 obj\n<< /Length 0 >>\nstream\n\nendstream\nendobj\n",
  ];
  let content = "%PDF-1.4\n";
  const offsets = objects.map((object) => {
    const offset = encoder.encode(content).byteLength;
    content += object;
    return offset;
  });
  const xrefOffset = encoder.encode(content).byteLength;
  content += "xref\n0 5\n0000000000 65535 f \n";
  content += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  content += `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encoder.encode(content);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createPdfLoadingTask", () => {
  it("parses the generated reader fixture with text and outline", async () => {
    vi.stubGlobal("DOMMatrix", class DOMMatrix {});
    vi.stubGlobal("ImageData", class ImageData {});
    vi.stubGlobal("Path2D", class Path2D {});
    const fixture = new TextEncoder().encode(generatedReaderPdf);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(fixture)),
    );

    const task = await createPdfLoadingTask("/book/generated-reader", new AbortController().signal);
    const document = await task.promise;
    const outline = await document.getOutline();
    const firstPage = await document.getPage(1);
    const text = await firstPage.getTextContent();
    const extracted = await extractPdfPage(document, 1);

    expect(document.numPages).toBe(3);
    expect(outline?.map((item) => item.title)).toEqual([
      "Section 1: Context Budgets",
      "Section 2: Evidence",
    ]);
    expect(text.items.some((item) => "str" in item && item.str.includes("Context Budgets"))).toBe(
      true,
    );
    expect(extracted).toEqual(
      expect.objectContaining({
        pageNumber: 1,
        text: expect.stringContaining("Context Budgets"),
        width: 612,
        height: 792,
      }),
    );
    await expect(extractPdfPage(document, 4)).rejects.toThrow("outside the document");
    await expect(loadPdfOutline(document)).resolves.toEqual([
      expect.objectContaining({ title: "Section 1: Context Budgets", pageNumber: 1 }),
      expect.objectContaining({ title: "Section 2: Evidence" }),
    ]);
    const layer = await createPdfTextLayer({
      textContentSource: text,
      container: globalThis.document.createElement("div"),
      viewport: firstPage.getViewport({ scale: 1 }),
    });
    expect(typeof layer.render).toBe("function");
    await task.destroy();
  });

  it("fetches and parses a valid PDF", async () => {
    vi.stubGlobal("DOMMatrix", class DOMMatrix {});
    vi.stubGlobal("ImageData", class ImageData {});
    vi.stubGlobal("Path2D", class Path2D {});
    const pdf = createOnePagePdf();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(pdf.buffer as ArrayBuffer)),
    );

    const task = await createPdfLoadingTask("/book/token", new AbortController().signal);
    const document = await task.promise;

    expect(document.numPages).toBe(1);
    await task.destroy();
  });

  it("rejects a frontend HTML fallback before PDF.js parsing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>fallback</html>")),
    );

    await expect(
      createPdfLoadingTask("/book/token", new AbortController().signal),
    ).rejects.toMatchObject({ translationKey: "error.invalidPdf" });
  });

  it("reports an unsuccessful HTTP response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 503 })),
    );

    await expect(
      createPdfLoadingTask("/book/missing", new AbortController().signal),
    ).rejects.toMatchObject({
      translationKey: "error.fetchPdf",
      values: { status: 503 },
    });
  });

  it("resolves asset URLs without a document global", async () => {
    vi.stubGlobal("document", undefined);
    const pdf = createOnePagePdf();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(pdf.buffer as ArrayBuffer)),
    );

    const task = await createPdfLoadingTask("/book/token", new AbortController().signal);
    await expect(task.promise).resolves.toHaveProperty("numPages", 1);
    await task.destroy();
  });
});

describe("loadPdfOutline", () => {
  const ref = { num: 7, gen: 0 };

  function outlineDocument(outline: unknown) {
    return {
      getOutline: vi.fn(async () => outline),
      getDestination: vi.fn(async (name: string) => (name === "named" ? [ref] : null)),
      getPageIndex: vi.fn(async (target: { num: number }) => {
        if (target.num !== 7) throw new Error("unknown page");
        return 4;
      }),
    } as unknown as PDFDocumentProxy;
  }

  it("has no entries without an outline", async () => {
    await expect(loadPdfOutline(outlineDocument(null))).resolves.toEqual([]);
    await expect(loadPdfOutline(outlineDocument([]))).resolves.toEqual([]);
  });

  it("resolves explicit and named destinations, and leaves the rest without a page", async () => {
    const outline = [
      { title: "Explicit", dest: [ref], items: [{ title: "Named", dest: "named" }] },
      { title: "No destination", dest: null },
      { title: "Blank", dest: "" },
      { title: "Missing name", dest: "missing" },
      { title: "Empty", dest: [] },
      { title: "Not a reference", dest: ["XYZ"] },
      { title: "Null reference", dest: [null] },
      { title: "No number", dest: [{ gen: 0 }] },
      { title: "Text number", dest: [{ num: "7", gen: 0 }] },
      { title: "No generation", dest: [{ num: 7 }] },
      { title: "Text generation", dest: [{ num: 7, gen: "0" }] },
      { title: "Unknown page", dest: [{ num: 8, gen: 0 }] },
    ];

    const nodes = await loadPdfOutline(outlineDocument(outline));

    expect(nodes.map((node) => [node.title, node.pageNumber])).toEqual([
      ["Explicit", 5],
      ["No destination", null],
      ["Blank", null],
      ["Missing name", null],
      ["Empty", null],
      ["Not a reference", null],
      ["Null reference", null],
      ["No number", null],
      ["Text number", null],
      ["No generation", null],
      ["Text generation", null],
      ["Unknown page", null],
    ]);
    expect(nodes[0]?.children).toEqual([{ title: "Named", pageNumber: 5, children: [] }]);
  });
});
