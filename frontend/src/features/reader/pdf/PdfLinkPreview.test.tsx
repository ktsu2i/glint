import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { PdfLinkPreview, usePdfPageImage } from "./PdfLinkPreview";

type FakeRender = { promise: Promise<void>; cancel: ReturnType<typeof vi.fn> };

function fakeDocument(
  renderPage: () => FakeRender = () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
) {
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 600 * scale,
      height: 800 * scale,
    })),
    render: vi.fn(renderPage),
  };
  return {
    document: { getPage: vi.fn(async () => page) } as unknown as PDFDocumentProxy,
    page,
  };
}

function cancelled(): Error {
  const error = new Error("cancelled");
  error.name = "RenderingCancelledException";
  return error;
}

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

beforeEach(() => {
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 2 });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("usePdfPageImage", () => {
  it("renders a page at the reader's scale, sharp on the screen", async () => {
    const { document, page } = fakeDocument();
    const { result } = renderHook(() => usePdfPageImage(document, 3, 0.5));

    await waitFor(() => expect(result.current).not.toBeNull());
    expect(document.getPage).toHaveBeenCalledWith(3);
    expect(page.getViewport).toHaveBeenCalledWith({ scale: 1 });
    expect(result.current?.width).toBe(300);
    expect(result.current?.height).toBe(400);
    expect(result.current?.canvas.width).toBe(600);
  });

  it("draws at the page's own size on a screen that reports no pixel ratio", async () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 0 });
    const { document } = fakeDocument();
    const { result } = renderHook(() => usePdfPageImage(document, 1, 0.5));

    await waitFor(() => expect(result.current?.canvas.width).toBe(300));
  });

  it("waits for a document and a scale", () => {
    const { document } = fakeDocument();

    expect(renderHook(() => usePdfPageImage(null, 1, 1)).result.current).toBeNull();
    expect(renderHook(() => usePdfPageImage(document, 1, 0)).result.current).toBeNull();
    expect(document.getPage).not.toHaveBeenCalled();
  });

  it("stops a render that is no longer wanted", async () => {
    const task = { promise: new Promise<void>(() => {}), cancel: vi.fn() };
    const { document, page } = fakeDocument(() => task);
    const { unmount } = renderHook(() => usePdfPageImage(document, 1, 1));
    await waitFor(() => expect(page.render).toHaveBeenCalled());

    unmount();

    expect(task.cancel).toHaveBeenCalled();
  });

  it("drops a page that arrives after it is no longer wanted", async () => {
    const { document, page } = fakeDocument();
    const { result, unmount } = renderHook(() => usePdfPageImage(document, 1, 1));
    unmount();
    await act(async () => {});

    expect(page.render).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it("drops a render that finishes after it is no longer wanted", async () => {
    let finish: (() => void) | undefined;
    const promise = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const { document, page } = fakeDocument(() => ({ promise, cancel: vi.fn() }));
    const { result, unmount } = renderHook(() => usePdfPageImage(document, 1, 1));
    await waitFor(() => expect(page.render).toHaveBeenCalled());

    unmount();
    await act(async () => finish?.());

    expect(result.current).toBeNull();
  });

  it("warns about a failed render but not a cancelled one", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failure = new Error("broken");
    const broken = fakeDocument(() => ({ promise: Promise.reject(failure), cancel: vi.fn() }));
    const stopped = fakeDocument(() => ({ promise: Promise.reject(cancelled()), cancel: vi.fn() }));

    renderHook(() => usePdfPageImage(broken.document, 1, 1));
    renderHook(() => usePdfPageImage(stopped.document, 1, 1));

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith("Rendering the link preview failed", failure),
    );
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("renders nothing without a canvas to draw on", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { document, page } = fakeDocument();
    renderHook(() => usePdfPageImage(document, 1, 1));
    await waitFor(() => expect(document.getPage).toHaveBeenCalled());
    await act(async () => {});

    expect(page.render).not.toHaveBeenCalled();
  });
});

function renderPreview(destination: { page: number; left: number | null; top: number | null }) {
  const { document } = fakeDocument();
  const onGo = vi.fn();
  render(
    <PdfLinkPreview
      document={document}
      destination={destination}
      scale={1}
      anchor={{ x: 400, top: 500, bottom: 516, width: 800 }}
      onGo={onGo}
      onPointerEnter={vi.fn()}
      onPointerLeave={vi.fn()}
    />,
    { wrapper },
  );
  return { onGo };
}

describe("PdfLinkPreview", () => {
  it("scrolls the page to the spot a link names", async () => {
    renderPreview({ page: 4, left: 0.5, top: 0.25 });
    const dialog = screen.getByRole("dialog", { name: "Preview of Page 4" });
    const frame = dialog.querySelector<HTMLElement>(".pdf-link-preview-frame");
    expect(dialog.querySelector(".pdf-link-preview-placeholder")).not.toBeNull();

    await waitFor(() => expect(dialog.querySelector("canvas")).not.toBeNull());
    expect(frame?.scrollTop).toBe(176);
    expect(frame?.scrollLeft).toBe(276);
    expect(screen.getByRole("button", { name: "Go to Page 4" })).toBeTruthy();
  });

  it("starts at the top corner when a link names no spot", async () => {
    const { onGo } = renderPreview({ page: 2, left: null, top: null });
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect(dialog.querySelector("canvas")).not.toBeNull());

    const frame = dialog.querySelector<HTMLElement>(".pdf-link-preview-frame");
    expect(frame?.scrollTop).toBe(0);
    expect(frame?.scrollLeft).toBe(0);
    screen.getByRole("button", { name: "Go to Page 2" }).click();
    expect(onGo).toHaveBeenCalledTimes(1);
  });
});
