import { act, render, renderHook } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PdfPagePreview } from "./PdfPagePreview";
import { usePdfPagePreview, usePdfPreviewCache, type PreviewCache } from "./usePdfPagePreview";

type FakeRender = { promise: Promise<void>; cancel: ReturnType<typeof vi.fn> };

function fakeDocument({
  width = 560,
  renderPage = () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
}: { width?: number; renderPage?: () => FakeRender } = {}) {
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: width * scale,
      height: 800 * scale,
    })),
    render: vi.fn(renderPage),
  };
  return { document: { getPage: vi.fn(async () => page) } as unknown as PDFDocumentProxy, page };
}

function drawable() {
  const context = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    Object.assign(context, { canvas: this });
    return context;
  });
  return context;
}

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 1 });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("usePdfPagePreview", () => {
  it("renders a page once and then serves it from the cache", async () => {
    drawable();
    const { document, page } = fakeDocument();
    const cache: PreviewCache = new Map();
    const { result, rerender } = renderHook(
      ({ pageNumber }) => usePdfPagePreview(document, cache, pageNumber),
      { initialProps: { pageNumber: 1 } },
    );
    expect(result.current).toBeNull();

    await settle();
    const first = result.current;
    expect(first?.width).toBe(112);

    rerender({ pageNumber: 2 });
    await settle();
    rerender({ pageNumber: 1 });
    expect(result.current).toBe(first);
    expect(page.render).toHaveBeenCalledTimes(2);
  });

  it("keeps the cache to the most recent pages", async () => {
    drawable();
    const { document } = fakeDocument();
    const cache: PreviewCache = new Map();
    for (let pageNumber = 1; pageNumber <= 40; pageNumber += 1) {
      cache.set(pageNumber, globalThis.document.createElement("canvas"));
    }
    renderHook(() => usePdfPagePreview(document, cache, 41));

    await settle();

    expect(cache.size).toBe(40);
    expect(cache.has(1)).toBe(false);
    expect(cache.has(41)).toBe(true);
  });

  it("has no image without a document, a page size, or a canvas to draw on", async () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 0 });
    const cache: PreviewCache = new Map();
    const none = renderHook(() => usePdfPagePreview(null, cache, 1));
    const flat = renderHook(() => usePdfPagePreview(fakeDocument({ width: 0 }).document, cache, 1));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const blank = renderHook(() => usePdfPagePreview(fakeDocument().document, cache, 2));

    await settle();

    expect(none.result.current).toBeNull();
    expect(flat.result.current).toBeNull();
    expect(blank.result.current).toBeNull();
    expect(cache.size).toBe(0);
  });

  it("cancels a render that is no longer wanted", async () => {
    drawable();
    let finish!: () => void;
    const task = {
      promise: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      cancel: vi.fn(),
    };
    const { document } = fakeDocument({ renderPage: () => task });
    const cache: PreviewCache = new Map();
    const { result, unmount } = renderHook(() => usePdfPagePreview(document, cache, 1));
    await settle();

    unmount();
    finish();
    await act(async () => {});

    expect(task.cancel).toHaveBeenCalled();
    expect(result.current).toBeNull();
    expect(cache.size).toBe(0);
  });

  it("warns about failed renders, but not cancelled ones", async () => {
    drawable();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const cancelled = Object.assign(new Error("cancelled"), {
      name: "RenderingCancelledException",
    });
    const failed = new Error("broken page");
    const reasons = [cancelled, failed];
    const { document } = fakeDocument({
      renderPage: () => ({ promise: Promise.reject(reasons.shift() ?? failed), cancel: vi.fn() }),
    });
    const cache: PreviewCache = new Map();
    const { rerender } = renderHook(
      ({ pageNumber }) => usePdfPagePreview(document, cache, pageNumber),
      {
        initialProps: { pageNumber: 1 },
      },
    );

    await settle();
    expect(warn).not.toHaveBeenCalled();
    rerender({ pageNumber: 2 });
    await settle();
    expect(warn).toHaveBeenCalledWith("Rendering the page preview failed", failed);
  });
});

describe("usePdfPreviewCache", () => {
  it("keeps one cache for the life of the reader", () => {
    const { result, rerender } = renderHook(() => usePdfPreviewCache());
    const cache = result.current;

    rerender();

    expect(result.current).toBe(cache);
  });
});

describe("PdfPagePreview", () => {
  it("shows a placeholder until the page image is ready, then draws it", async () => {
    const context = drawable();
    const { document } = fakeDocument();
    const { container } = render(
      <PdfPagePreview document={document} cache={new Map()} pageNumber={1} label="Page 1" />,
    );
    expect(container.querySelector(".reader-slider-preview-placeholder")).not.toBeNull();

    await settle();

    const canvas = container.querySelector("canvas");
    expect(canvas?.width).toBe(112);
    expect(context.drawImage).toHaveBeenCalled();
  });

  it("leaves the image blank when the canvas cannot be drawn on", () => {
    const image = globalThis.document.createElement("canvas");
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { container } = render(
      <PdfPagePreview
        document={null}
        cache={new Map([[1, image]])}
        pageNumber={1}
        label="Page 1"
      />,
    );

    expect(container.querySelector("canvas")?.width).toBe(300);
  });
});
