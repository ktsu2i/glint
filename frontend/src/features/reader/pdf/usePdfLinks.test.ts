import { renderHook, waitFor } from "@testing-library/react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { loadPdfLinks, usePdfLinks } from "./usePdfLinks";

// A 200 x 100 page whose PDF y axis points up, as in a real PDF.
function makePage(annotations: unknown[]) {
  return {
    getAnnotations: vi.fn(async () => annotations),
    getViewport: vi.fn(() => ({ width: 200, height: 100, transform: [1, 0, 0, -1, 0, 100] })),
  } as unknown as PDFPageProxy;
}

function makeDocument(pages: Record<number, PDFPageProxy | Error>) {
  return {
    getPage: vi.fn(async (pageNumber: number) => {
      const page = pages[pageNumber];
      if (!page || page instanceof Error) {
        throw page ?? new Error("missing page");
      }
      return page;
    }),
  } as unknown as PDFDocumentProxy & { getPage: ReturnType<typeof vi.fn> };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadPdfLinks", () => {
  it("keeps web and email links as fractions of the page", async () => {
    const page = makePage([
      { subtype: "Link", url: "https://example.com", rect: [20, 70, 80, 90] },
      { subtype: "Link", url: "mailto:reader@example.com", rect: [100, 0, 200, 10] },
    ]);

    await expect(loadPdfLinks(page)).resolves.toEqual([
      { url: "https://example.com", x: 0.1, y: 0.1, width: 0.3, height: 0.2 },
      { url: "mailto:reader@example.com", x: 0.5, y: 0.9, width: 0.5, height: 0.1 },
    ]);
    expect(page.getAnnotations).toHaveBeenCalledWith({ intent: "display" });
  });

  it("clips links to the page and skips everything else", async () => {
    const page = makePage([
      { subtype: "Link", url: "https://clipped.example", rect: [-20, 50, 220, 120] },
      { subtype: "Link", dest: [0], rect: [0, 0, 10, 10] },
      { subtype: "Link", url: "javascript:alert(1)", rect: [0, 0, 10, 10] },
      { subtype: "Link", url: "https://example.com", rect: [0, 0, 10] },
      { subtype: "Link", url: "https://example.com", rect: [0, 0, 10, Number.NaN] },
      { subtype: "Link", url: "https://example.com", rect: "0 0 10 10" },
      { subtype: "Link", url: "https://example.com", rect: [10, 10, 10, 20] },
      { subtype: "Link", url: "https://example.com", rect: [300, 0, 400, 10] },
      { subtype: "Text", url: "https://example.com", rect: [0, 0, 10, 10] },
      null,
      "Link",
    ]);

    await expect(loadPdfLinks(page)).resolves.toEqual([
      { url: "https://clipped.example", x: 0, y: 0, width: 1, height: 0.5 },
    ]);
  });
});

describe("usePdfLinks", () => {
  it("loads the links of the pages on screen", async () => {
    const link = { subtype: "Link", url: "https://example.com", rect: [0, 0, 20, 10] };
    const document = makeDocument({ 1: makePage([link]), 2: makePage([]) });

    const { result, rerender } = renderHook(({ pages }) => usePdfLinks(document, pages), {
      initialProps: { pages: [1, 2] },
    });

    await waitFor(() => expect(result.current.size).toBe(2));
    expect(result.current.get(1)).toEqual([
      { url: "https://example.com", x: 0, y: 0.9, width: 0.1, height: 0.1 },
    ]);
    expect(result.current.get(2)).toEqual([]);

    rerender({ pages: [1, 2] });
    expect(document.getPage).toHaveBeenCalledTimes(2);
  });

  it("treats a page whose links cannot be read as having none", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("broken page");
    const document = makeDocument({ 1: failure });

    const { result } = renderHook(() => usePdfLinks(document, [1]));

    await waitFor(() => expect(result.current.get(1)).toEqual([]));
    expect(warn).toHaveBeenCalledWith("Reading the links on a PDF page failed", failure);
  });

  it("waits for a document and pages on screen", () => {
    const document = makeDocument({});

    const empty = renderHook(() => usePdfLinks(null, [1]));
    const none = renderHook(() => usePdfLinks(document, []));

    expect(empty.result.current.size).toBe(0);
    expect(none.result.current.size).toBe(0);
    expect(document.getPage).not.toHaveBeenCalled();
  });

  it("drops links that arrive after the pages change", async () => {
    let resolveFirst: ((page: PDFPageProxy) => void) | undefined;
    const first = new Promise<PDFPageProxy>((resolve) => {
      resolveFirst = resolve;
    });
    const later = makePage([]);
    const document = {
      getPage: vi.fn((pageNumber: number) => (pageNumber === 1 ? first : Promise.resolve(later))),
    } as unknown as PDFDocumentProxy;

    const { result, rerender } = renderHook(({ pages }) => usePdfLinks(document, pages), {
      initialProps: { pages: [1] },
    });
    rerender({ pages: [3] });
    await waitFor(() => expect(result.current.get(3)).toEqual([]));

    resolveFirst?.(makePage([{ subtype: "Link", url: "https://example.com", rect: [0, 0, 1, 1] }]));
    await first;
    await Promise.resolve();
    expect(result.current.has(1)).toBe(false);
  });
});
