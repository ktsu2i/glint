import { renderHook, waitFor } from "@testing-library/react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { loadPdfLinks, resolveDestination, usePdfLinks } from "./usePdfLinks";

// A 200 x 100 page whose PDF y axis points up, as in a real PDF.
function makePage(annotations: unknown[]) {
  return {
    getAnnotations: vi.fn(async () => annotations),
    getViewport: vi.fn(() => ({ width: 200, height: 100, transform: [1, 0, 0, -1, 0, 100] })),
  } as unknown as PDFPageProxy;
}

function makeDocument(
  pages: Record<number, PDFPageProxy | Error>,
  {
    numPages = 10,
    destinations = {},
  }: { numPages?: number; destinations?: Record<string, unknown[] | null> } = {},
) {
  return {
    numPages,
    getDestination: vi.fn(async (name: string) => destinations[name] ?? null),
    getPageIndex: vi.fn(async (ref: { num: number }) => {
      if (ref.num < 0) {
        throw new Error("unknown ref");
      }
      return ref.num;
    }),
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

    await expect(loadPdfLinks(makeDocument({}), page)).resolves.toEqual([
      { kind: "web", url: "https://example.com", x: 0.1, y: 0.1, width: 0.3, height: 0.2 },
      {
        kind: "web",
        url: "mailto:reader@example.com",
        x: 0.5,
        y: 0.9,
        width: 0.5,
        height: 0.1,
      },
    ]);
    expect(page.getAnnotations).toHaveBeenCalledWith({ intent: "display" });
  });

  it("clips links to the page and skips everything else", async () => {
    const page = makePage([
      { subtype: "Link", url: "https://clipped.example", rect: [-20, 50, 220, 120] },
      { subtype: "Link", url: "javascript:alert(1)", rect: [0, 0, 10, 10] },
      { subtype: "Link", rect: [0, 0, 10, 10] },
      { subtype: "Link", dest: null, rect: [0, 0, 10, 10] },
      { subtype: "Link", url: "https://example.com", rect: [0, 0, 10] },
      { subtype: "Link", url: "https://example.com", rect: [0, 0, 10, Number.NaN] },
      { subtype: "Link", url: "https://example.com", rect: "0 0 10 10" },
      { subtype: "Link", url: "https://example.com", rect: [10, 10, 10, 20] },
      { subtype: "Link", url: "https://example.com", rect: [300, 0, 400, 10] },
      { subtype: "Text", url: "https://example.com", rect: [0, 0, 10, 10] },
      null,
      "Link",
    ]);

    await expect(loadPdfLinks(makeDocument({}), page)).resolves.toEqual([
      { kind: "web", url: "https://clipped.example", x: 0, y: 0, width: 1, height: 0.5 },
    ]);
  });

  it("keeps links to other pages with the page and spot they lead to", async () => {
    const target = makePage([]);
    const document = makeDocument(
      { 3: target },
      { destinations: { notes: [{ num: 2, gen: 0 }, { name: "XYZ" }, 50, 80, null] } },
    );
    const page = makePage([
      { subtype: "Link", dest: "notes", rect: [20, 70, 80, 90] },
      { subtype: "Link", dest: [4, { name: "Fit" }], rect: [0, 0, 20, 10] },
      { subtype: "Link", dest: "missing", rect: [0, 0, 20, 10] },
    ]);

    await expect(loadPdfLinks(document, page)).resolves.toEqual([
      { kind: "page", page: 3, left: 0.25, top: 0.2, x: 0.1, y: 0.1, width: 0.3, height: 0.2 },
      { kind: "page", page: 5, left: null, top: null, x: 0, y: 0.9, width: 0.1, height: 0.1 },
    ]);
  });

  it("skips a link whose destination cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const page = makePage([{ subtype: "Link", dest: [{ num: -1, gen: 0 }], rect: [0, 0, 20, 10] }]);

    await expect(loadPdfLinks(makeDocument({}), page)).resolves.toEqual([]);
    expect(warn).toHaveBeenCalledWith("Resolving a link in the PDF failed", expect.any(Error));
  });
});

describe("resolveDestination", () => {
  const ref = { num: 0, gen: 0 };

  it("reads the spot each kind of destination names", async () => {
    const document = makeDocument({ 1: makePage([]) });

    await expect(resolveDestination(document, [ref, { name: "FitH" }, 25])).resolves.toEqual({
      page: 1,
      left: null,
      top: 0.75,
    });
    await expect(resolveDestination(document, [ref, { name: "FitBH" }, null])).resolves.toEqual({
      page: 1,
      left: null,
      top: null,
    });
    await expect(resolveDestination(document, [ref, { name: "FitV" }, 40])).resolves.toEqual({
      page: 1,
      left: 0.2,
      top: null,
    });
    await expect(resolveDestination(document, [ref, { name: "FitBV" }, 40])).resolves.toEqual({
      page: 1,
      left: 0.2,
      top: null,
    });
    await expect(
      resolveDestination(document, [ref, { name: "FitR" }, 100, 10, 150, 60]),
    ).resolves.toEqual({ page: 1, left: 0.5, top: 0.4 });
    await expect(resolveDestination(document, [ref, "XYZ", 300, -50])).resolves.toEqual({
      page: 1,
      left: null,
      top: null,
    });
    await expect(resolveDestination(document, [ref, { name: "XYZ" }, 300, -50])).resolves.toEqual({
      page: 1,
      left: 1,
      top: 1,
    });
  });

  it("finds nothing outside the document or without a page", async () => {
    const document = makeDocument({}, { numPages: 2 });

    await expect(resolveDestination(document, [2])).resolves.toBeNull();
    await expect(resolveDestination(document, [-1])).resolves.toBeNull();
    await expect(resolveDestination(document, [1.5])).resolves.toBeNull();
    await expect(resolveDestination(document, ["page"])).resolves.toBeNull();
    await expect(resolveDestination(document, [])).resolves.toBeNull();
    await expect(resolveDestination(document, "missing")).resolves.toBeNull();
    await expect(resolveDestination(document, { num: 1 })).resolves.toBeNull();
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
      { kind: "web", url: "https://example.com", x: 0, y: 0.9, width: 0.1, height: 0.1 },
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
