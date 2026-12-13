import { act, renderHook, waitFor } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const loader = vi.hoisted(() => ({ createPdfTextLayer: vi.fn() }));
vi.mock("../../../shared/pdf/loadPdf", () => loader);

import { I18nProvider } from "../../../shared/i18n/i18n";
import { usePdfPageRender, type ViewMode } from "./usePdfPageRender";
import type { ZoomMode } from "./usePdfStage";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

type Settle<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function deferred<T>(): Settle<T> {
  let settle!: Omit<Settle<T>, "promise">;
  const promise = new Promise<T>((resolve, reject) => {
    settle = { resolve, reject };
  });
  return { promise, ...settle };
}

const textContent = {
  items: [{ str: "Page text", hasEOL: false }, { type: "beginMarkedContent" }],
};

function fakePage({
  width = 100,
  height = 200,
  render = () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
  text = () => Promise.resolve(textContent),
}: {
  width?: number;
  height?: number;
  render?: () => { promise: Promise<void>; cancel: () => void };
  text?: () => Promise<unknown>;
} = {}) {
  return {
    getViewport: ({ scale }: { scale: number }) => ({
      width: width * scale,
      height: height * scale,
      scale,
    }),
    render: vi.fn(render),
    getTextContent: vi.fn(text),
  };
}

function fakeDocument(page: ReturnType<typeof fakePage>, numPages = 1) {
  return { numPages, getPage: vi.fn(async () => page) } as unknown as PDFDocumentProxy;
}

function fakeLayer(render: () => Promise<void> = () => Promise.resolve()) {
  return { render: vi.fn(render), cancel: vi.fn() };
}

function drawableCanvases() {
  const context = { drawImage: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
  return context;
}

type Options = {
  document: PDFDocumentProxy;
  viewMode?: ViewMode;
  zoomMode?: ZoomMode;
  stageSize?: { width: number; height: number };
  left?: HTMLCanvasElement | null;
  right?: HTMLCanvasElement | null;
  textLayer?: HTMLDivElement | null;
};

function renderPages({
  document,
  viewMode = "single",
  zoomMode = { kind: "fit-page" },
  stageSize = { width: 400, height: 400 },
  left = globalThis.document.createElement("canvas"),
  right = null,
  textLayer = globalThis.document.createElement("div"),
}: Options) {
  const callbacks = { onDrawn: vi.fn(), onTextReady: vi.fn(), onError: vi.fn() };
  const canvases = [{ current: left }, { current: right }] as const;
  const textLayers = [{ current: textLayer }, { current: null }] as const;
  const hook = renderHook(
    () =>
      usePdfPageRender({
        document,
        pageNumber: 1,
        viewMode,
        zoomMode,
        stageSize,
        canvases: [...canvases],
        textLayers: [...textLayers],
        ...callbacks,
      }),
    { wrapper },
  );
  return { ...hook, ...callbacks };
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 1 });
  loader.createPdfTextLayer.mockResolvedValue(fakeLayer());
});

describe("usePdfPageRender", () => {
  it("waits for the canvases it draws on", async () => {
    const document = fakeDocument(fakePage(), 2);

    renderPages({ document, left: null });
    renderPages({ document, viewMode: "spread" });
    await act(async () => {});

    expect(document.getPage).not.toHaveBeenCalled();
  });

  it("draws at the chosen zoom when there is no room to fit the page", async () => {
    drawableCanvases();
    const { onDrawn } = renderPages({
      document: fakeDocument(fakePage()),
      zoomMode: { kind: "manual", value: 1.5 },
      stageSize: { width: 0, height: 0 },
    });

    await waitFor(() => expect(onDrawn).toHaveBeenCalledWith(1.5));
  });

  it("fits the page width and lets a tall page run past the reader", async () => {
    drawableCanvases();
    const { onDrawn } = renderPages({
      document: fakeDocument(fakePage({ width: 100, height: 200 })),
      zoomMode: { kind: "fit-width" },
      stageSize: { width: 250, height: 100 },
    });

    await waitFor(() => expect(onDrawn).toHaveBeenCalledWith(2.5));
  });

  it("waits for the reader's size before fitting the page width", async () => {
    const document = fakeDocument(fakePage());

    renderPages({ document, zoomMode: { kind: "fit-width" }, stageSize: { width: 0, height: 0 } });
    await act(async () => {});

    expect(document.getPage).not.toHaveBeenCalled();
  });

  it("fits a page without a size at its natural scale", async () => {
    drawableCanvases();
    const { onDrawn } = renderPages({ document: fakeDocument(fakePage({ width: 0, height: 0 })) });

    await waitFor(() => expect(onDrawn).toHaveBeenCalledWith(1));
  });

  it("reports a canvas it cannot draw on", async () => {
    const left = globalThis.document.createElement("canvas");
    const context = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return this === left ? context : null;
    });
    const { onError } = renderPages({ document: fakeDocument(fakePage()), left });

    await waitFor(() => expect(onError).toHaveBeenCalledWith("Could not initialize the canvas."));
  });

  it("reads the text without a text layer to fill", async () => {
    drawableCanvases();
    const { result, onTextReady } = renderPages({
      document: fakeDocument(fakePage()),
      textLayer: null,
    });

    await waitFor(() => expect(onTextReady).toHaveBeenCalledWith(1));
    expect(result.current.readableText).toEqual({ pageNumber: 1, text: "Page text" });
    expect(loader.createPdfTextLayer).not.toHaveBeenCalled();
  });

  it.each([
    ["the page's language", { ...textContent, lang: "de" }, "de"],
    ["no language when the page has none", textContent, ""],
  ])("lays out the text layer in %s, as pdf.js measures it", async (_, text, lang) => {
    drawableCanvases();
    const textLayer = globalThis.document.createElement("div");
    renderPages({ document: fakeDocument(fakePage({ text: async () => text })), textLayer });

    await waitFor(() => expect(loader.createPdfTextLayer).toHaveBeenCalled());
    expect(textLayer.lang).toBe(lang);
    expect(textLayer.hasAttribute("lang")).toBe(true);
  });

  it("stops when unmounted while the text loads", async () => {
    drawableCanvases();
    const text = deferred<unknown>();
    const { unmount, onDrawn, onTextReady } = renderPages({
      document: fakeDocument(fakePage({ text: () => text.promise })),
    });
    await waitFor(() => expect(onDrawn).toHaveBeenCalled());

    unmount();
    await act(async () => text.resolve(textContent));

    expect(onTextReady).not.toHaveBeenCalled();
  });

  it("cancels a text layer created after unmount", async () => {
    drawableCanvases();
    const created = deferred<ReturnType<typeof fakeLayer>>();
    loader.createPdfTextLayer.mockReturnValue(created.promise);
    const { unmount } = renderPages({ document: fakeDocument(fakePage()) });
    await waitFor(() => expect(loader.createPdfTextLayer).toHaveBeenCalled());

    unmount();
    const layer = fakeLayer();
    await act(async () => created.resolve(layer));

    expect(layer.cancel).toHaveBeenCalled();
    expect(layer.render).not.toHaveBeenCalled();
  });

  it.each([
    ["finishes", (layer: Settle<void>) => layer.resolve()],
    ["fails", (layer: Settle<void>) => layer.reject(new Error("late"))],
  ])("stays quiet when a text layer %s after unmount", async (_, settle) => {
    drawableCanvases();
    const rendering = deferred<void>();
    const layer = fakeLayer(() => rendering.promise);
    loader.createPdfTextLayer.mockResolvedValue(layer);
    const { unmount, onError } = renderPages({ document: fakeDocument(fakePage()) });
    await waitFor(() => expect(layer.render).toHaveBeenCalled());

    unmount();
    await act(async () => settle(rendering));

    expect(layer.cancel).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("ignores an aborted text layer and reports other text layer failures", async () => {
    drawableCanvases();
    const aborted = Object.assign(new Error("aborted"), { name: "AbortException" });
    loader.createPdfTextLayer
      .mockResolvedValueOnce(fakeLayer(() => Promise.reject(aborted)))
      .mockResolvedValueOnce(fakeLayer(() => Promise.reject(new Error("layer failed"))));
    const first = renderPages({ document: fakeDocument(fakePage()) });
    await waitFor(() => expect(loader.createPdfTextLayer).toHaveBeenCalledOnce());
    await act(async () => {});
    expect(first.onError).not.toHaveBeenCalled();

    const second = renderPages({ document: fakeDocument(fakePage()) });
    await waitFor(() => expect(second.onError).toHaveBeenCalledWith("layer failed"));
  });
});
