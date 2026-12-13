import { act, render, waitFor } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PdfMagnifier } from "./PdfMagnifier";

type Box = { left: number; top: number; width: number; height: number };

function rect({ left, top, width, height }: Box): DOMRect {
  return {
    left,
    top,
    width,
    height,
    x: left,
    y: top,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  };
}

function fakeDocument() {
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 600 * scale,
      height: 800 * scale,
    })),
    render: vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() })),
  };
  return { getPage: vi.fn(async () => page) } as unknown as PDFDocumentProxy;
}

/** A stage holding pages at the given boxes, as the reader lays them out. */
function makeStage(pages: Record<number, Box>) {
  const stage = document.createElement("div");
  for (const [pageNumber, box] of Object.entries(pages)) {
    const page = document.createElement("div");
    page.className = "pdf-page";
    page.dataset.page = pageNumber;
    page.getBoundingClientRect = () => rect(box);
    stage.append(page);
  }
  document.body.append(stage);
  return stage;
}

const wideReader = { left: 0, top: 0, width: 1000, height: 600 };

function makeReader(box: Box = wideReader) {
  const reader = document.createElement("section");
  reader.getBoundingClientRect = () => rect(box);
  return { current: reader };
}

function move(stage: HTMLElement, x: number, y: number, buttons = 0) {
  act(() => {
    stage.dispatchEvent(new MouseEvent("pointermove", { clientX: x, clientY: y, buttons }));
  });
}

function band() {
  return document.querySelector<HTMLElement>(".pdf-magnifier");
}

function bandPage() {
  return document.querySelector<HTMLElement>(".pdf-magnifier-page");
}

const firstPage = { left: 100, top: 50, width: 300, height: 400 };

beforeEach(() => {
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 1 });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    {} as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("PdfMagnifier", () => {
  it("enlarges the lines under the pointer in a band across the page", async () => {
    const stage = makeStage({ 1: firstPage });
    const overlay = vi.fn((pageNumber: number) => <div data-testid={`overlay-${pageNumber}`} />);
    const { getByTestId } = render(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={makeReader()}
        pages={[1]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={overlay}
      />,
    );

    move(stage, 250, 150);
    await waitFor(() => expect(band()).not.toBeNull());
    // The page shows at 0.5, so the band draws it at 0.75: 450 by 600, a third of it 200 tall.
    expect(band()?.style.left).toBe("25px");
    expect(band()?.style.top).toBe("50px");
    expect(band()?.style.width).toBe("450px");
    expect(band()?.style.height).toBe("200px");
    expect(bandPage()?.style.width).toBe("450px");
    // A quarter of the way down the page sits in the middle of the band.
    expect(bandPage()?.style.transform).toBe("translate(0px, -50px)");
    expect(document.querySelector(".pdf-magnifier-canvas canvas")).not.toBeNull();
    expect(getByTestId("overlay-1")).toBeTruthy();
  });

  it("follows the pointer across an enlarged page wider than the reader", async () => {
    const stage = makeStage({ 1: firstPage });
    render(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={makeReader({ left: 0, top: 0, width: 300, height: 600 })}
        pages={[1]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={() => null}
      />,
    );

    move(stage, 250, 50);
    await waitFor(() => expect(band()).not.toBeNull());
    expect(band()?.style.left).toBe("16px");
    expect(band()?.style.width).toBe("268px");
    // Near the top, the band stops at the reader's edge and the line stays at the pointer.
    expect(band()?.style.top).toBe("16px");
    expect(bandPage()?.style.transform).toBe("translate(-91px, 34px)");
  });

  it("enlarges whichever page of a spread the pointer is on", async () => {
    const stage = makeStage({
      2: { left: 0, top: 0, width: 0, height: 0 },
      4: { left: 400, top: 50, width: 300, height: 400 },
      5: { left: 700, top: 50, width: 300, height: 400 },
    });
    const overlay = vi.fn((_pageNumber: number) => null);
    render(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={makeReader()}
        pages={[4, 5]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={overlay}
      />,
    );

    move(stage, 800, 250);
    await waitFor(() => expect(band()).not.toBeNull());
    expect(overlay).toHaveBeenLastCalledWith(5);
    move(stage, 500, 250);
    expect(overlay).toHaveBeenLastCalledWith(4);
  });

  it("hides the band off the pages, while a press selects text, and when the pointer leaves", async () => {
    const stage = makeStage({ 1: firstPage });
    render(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={makeReader()}
        pages={[1]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={() => null}
      />,
    );

    move(stage, 250, 150);
    await waitFor(() => expect(band()).not.toBeNull());
    move(stage, 20, 150);
    expect(band()).toBeNull();
    move(stage, 250, 150);
    expect(band()).not.toBeNull();
    move(stage, 250, 150, 1);
    expect(band()).toBeNull();
    move(stage, 250, 150);
    act(() => {
      stage.dispatchEvent(new MouseEvent("pointerleave"));
    });
    expect(band()).toBeNull();
    // A scroll with the pointer away leaves the band hidden.
    act(() => {
      stage.dispatchEvent(new Event("scroll"));
    });
    expect(band()).toBeNull();
  });

  it("places the band again when the pages scroll under a resting pointer", async () => {
    const box = { ...firstPage };
    const stage = makeStage({});
    const page = document.createElement("div");
    page.className = "pdf-page";
    page.dataset.page = "1";
    page.getBoundingClientRect = () => rect(box);
    stage.append(page);
    render(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={makeReader()}
        pages={[1]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={() => null}
      />,
    );

    move(stage, 250, 150);
    await waitFor(() => expect(band()).not.toBeNull());
    box.top = -50;
    act(() => {
      stage.dispatchEvent(new Event("scroll"));
    });
    expect(bandPage()?.style.transform).toBe("translate(0px, -200px)");
  });

  it("shows nothing until the enlarged page is drawn for the current zoom", async () => {
    const stage = makeStage({ 1: firstPage });
    const pdf = fakeDocument();
    const props = {
      document: pdf,
      stage,
      readerRef: makeReader(),
      pages: [1],
      scale: 0.5,
      renderOverlay: () => null,
    };
    const { rerender } = render(<PdfMagnifier {...props} zoom={1.5} />);
    move(stage, 250, 150);
    await waitFor(() => expect(band()).not.toBeNull());

    rerender(<PdfMagnifier {...props} zoom={2} />);
    expect(band()).toBeNull();
    await waitFor(() => expect(bandPage()?.style.width).toBe("600px"));
  });

  it("draws no larger than the reader's largest zoom", async () => {
    const stage = makeStage({ 1: firstPage });
    render(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={makeReader()}
        pages={[1]}
        scale={2}
        zoom={2.5}
        renderOverlay={() => null}
      />,
    );

    move(stage, 250, 150);
    await waitFor(() => expect(bandPage()?.style.width).toBe("1800px"));
    // A third of a page that large is taller than the reader, so the band fits inside it.
    expect(band()?.style.height).toBe("568px");
    expect(band()?.style.top).toBe("16px");
  });

  it("waits for a document, pages, and the reader", () => {
    const stage = makeStage({ 1: firstPage });
    const { rerender } = render(
      <PdfMagnifier
        document={null}
        stage={stage}
        readerRef={makeReader()}
        pages={[]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={() => null}
      />,
    );
    move(stage, 250, 150);
    expect(band()).toBeNull();

    rerender(
      <PdfMagnifier
        document={fakeDocument()}
        stage={stage}
        readerRef={{ current: null }}
        pages={[1]}
        scale={0.5}
        zoom={1.5}
        renderOverlay={() => null}
      />,
    );
    move(stage, 250, 150);
    expect(band()).toBeNull();
  });
});
