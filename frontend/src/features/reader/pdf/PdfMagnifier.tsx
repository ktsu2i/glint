import { useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEventListener } from "../../../shared/lib/useEventListener";
import { usePdfPageImage, type PageImage } from "./PdfLinkPreview";
import { maxScale } from "./usePdfStage";

export const minMagnifierZoom = 1.25;
export const maxMagnifierZoom = 2.5;
export const defaultMagnifierZoom = 1.5;

// The band shows a third of a page around the pointer, and keeps this far from the reader's edges.
const pageShare = 1 / 3;
const edgeMargin = 16;

type Point = { x: number; y: number };

/** Where the pointer is on a page, in the reader's coordinates. */
type Focus = {
  pageNumber: number;
  page: DOMRect;
  reader: DOMRect;
  pointer: Point;
};

type PdfMagnifierProps = {
  document: PDFDocumentProxy | null;
  stage: HTMLElement | null;
  readerRef: RefObject<HTMLElement | null>;
  /** The pages on screen, as the reader renders them. */
  pages: readonly number[];
  /** The scale the pages are shown at. */
  scale: number;
  zoom: number;
  /** Draws what sits on top of a page, such as highlights, over the enlarged page too. */
  renderOverlay: (pageNumber: number) => ReactNode;
};

function focusAt(stage: HTMLElement, reader: HTMLElement, pointer: Point): Focus | null {
  for (const page of stage.querySelectorAll<HTMLElement>(".pdf-page[data-page]")) {
    const box = page.getBoundingClientRect();
    if (
      box.width > 0 &&
      box.height > 0 &&
      pointer.x >= box.left &&
      pointer.x <= box.right &&
      pointer.y >= box.top &&
      pointer.y <= box.bottom
    ) {
      return {
        pageNumber: Number(page.dataset.page),
        page: box,
        reader: reader.getBoundingClientRect(),
        pointer,
      };
    }
  }
  return null;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/** Places a band across the page at the pointer, showing the enlarged page under it. */
function bandLayout({ page, reader, pointer }: Focus, image: PageImage) {
  const width = Math.min(image.width, reader.width - edgeMargin * 2);
  const pageCenter = page.left + page.width / 2 - reader.left;
  const left = clamp(pageCenter - width / 2, edgeMargin, reader.width - edgeMargin - width);
  const height = Math.min(image.height * pageShare, reader.height - edgeMargin * 2);
  const pointerY = pointer.y - reader.top;
  const top = clamp(pointerY - height / 2, edgeMargin, reader.height - edgeMargin - height);
  const across = (pointer.x - page.left) / page.width;
  const down = (pointer.y - page.top) / page.height;
  // A band narrower than the enlarged page follows the pointer across it, edge to edge.
  const offsetX =
    width >= image.width ? (width - image.width) / 2 : -across * (image.width - width);
  // The line under the pointer stays at the pointer's height, even where the band meets an edge.
  const offsetY = pointerY - top - down * image.height;
  return { left, top, width, height, offsetX, offsetY };
}

/** A band that shows the lines under the pointer a little larger, for reading small text. */
export function PdfMagnifier({
  document,
  stage,
  readerRef,
  pages,
  scale,
  zoom,
  renderOverlay,
}: PdfMagnifierProps) {
  const [focus, setFocus] = useState<Focus | null>(null);
  const pointerRef = useRef<Point | null>(null);
  const lensScale = Math.min(maxScale, scale * zoom);
  // A page that is not there gets no scale, so nothing is drawn for it.
  const leftImage = usePdfPageImage(
    document,
    pages[0] ?? 0,
    pages[0] === undefined ? 0 : lensScale,
  );
  const rightImage = usePdfPageImage(
    document,
    pages[1] ?? 0,
    pages[1] === undefined ? 0 : lensScale,
  );

  function follow(node: HTMLElement, next: Point | null) {
    const reader = readerRef.current;
    pointerRef.current = next;
    setFocus(next && reader ? focusAt(node, reader, next) : null);
  }

  useEventListener(stage, "pointermove", (event, node) => {
    // A press is selecting text, which the band would hide.
    follow(node, event.buttons === 0 ? { x: event.clientX, y: event.clientY } : null);
  });
  useEventListener(stage, "pointerleave", (_event, node) => follow(node, null));
  useEventListener(stage, "scroll", (_event, node) => follow(node, pointerRef.current));

  const image = [leftImage, rightImage].find(
    (candidate) =>
      candidate !== null &&
      candidate.pageNumber === focus?.pageNumber &&
      candidate.scale === lensScale,
  );

  if (!focus || !image) {
    return null;
  }
  return <MagnifierBand focus={focus} image={image} overlay={renderOverlay(image.pageNumber)} />;
}

function MagnifierBand({
  focus,
  image,
  overlay,
}: {
  focus: Focus;
  image: PageImage;
  overlay: ReactNode;
}) {
  const attach = useCallback(
    (node: HTMLDivElement | null) => node?.replaceChildren(image.canvas),
    [image],
  );
  const band = bandLayout(focus, image);
  return (
    <div
      className="pdf-magnifier"
      aria-hidden="true"
      style={{ left: band.left, top: band.top, width: band.width, height: band.height }}
    >
      <div
        className="pdf-magnifier-page"
        style={{
          width: image.width,
          height: image.height,
          transform: `translate(${band.offsetX}px, ${band.offsetY}px)`,
        }}
      >
        <div ref={attach} className="pdf-magnifier-canvas" />
        {overlay}
      </div>
    </div>
  );
}
