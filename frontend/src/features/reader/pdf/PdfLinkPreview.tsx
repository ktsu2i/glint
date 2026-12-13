import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useTranslation } from "react-i18next";
import type { FloatingAnchor } from "../common/HighlightToolbars";
import { LinkPreview } from "../common/LinkPreview";
import type { PdfDestination } from "./usePdfLinks";

// Room left above and beside the spot a link leads to, so its line is not cut off.
const spotMargin = 24;

export type PageImage = {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** The page and scale it was drawn for, so an image left from before can be told apart. */
  pageNumber: number;
  scale: number;
};

/** Renders a page at the scale the reader shows pages, so its text reads at the same size. */
export function usePdfPageImage(
  document: PDFDocumentProxy | null,
  pageNumber: number,
  scale: number,
): PageImage | null {
  const [image, setImage] = useState<PageImage | null>(null);

  useEffect(() => {
    if (!document || !(scale > 0)) {
      return;
    }
    let active = true;
    let task: RenderTask | undefined;
    const render = async () => {
      const page = await document.getPage(pageNumber);
      const outputScale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      const viewport = page.getViewport({ scale: scale * outputScale });
      const canvas = globalThis.document.createElement("canvas");
      const context = canvas.getContext("2d");
      if (!active || !context) {
        return;
      }
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      task = page.render({ canvas, canvasContext: context, viewport });
      await task.promise;
      if (active) {
        setImage({
          canvas,
          width: viewport.width / outputScale,
          height: viewport.height / outputScale,
          pageNumber,
          scale,
        });
      }
    };
    render().catch((reason: unknown) => {
      if (!(reason instanceof Error && reason.name === "RenderingCancelledException")) {
        console.warn("Rendering the link preview failed", reason);
      }
    });
    return () => {
      active = false;
      task?.cancel();
    };
  }, [document, pageNumber, scale]);

  return image;
}

type PdfLinkPreviewProps = {
  document: PDFDocumentProxy | null;
  destination: PdfDestination;
  scale: number;
  anchor: FloatingAnchor;
  onGo: () => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

/** Shows the part of the page a link leads to, scrolled to the spot it names. */
export function PdfLinkPreview({
  document,
  destination,
  scale,
  anchor,
  onGo,
  onPointerEnter,
  onPointerLeave,
}: PdfLinkPreviewProps) {
  const { t } = useTranslation();
  const image = usePdfPageImage(document, destination.page, scale);
  const pageRef = useRef<HTMLDivElement>(null);
  const { left, top } = destination;

  // React attaches the page's ref before the frame's, so the page is there to fill.
  const showSpot = useCallback(
    (frame: HTMLDivElement | null) => {
      if (!image || !frame) {
        return;
      }
      pageRef.current?.replaceChildren(image.canvas);
      frame.scrollTop = top === null ? 0 : Math.max(0, top * image.height - spotMargin);
      frame.scrollLeft = left === null ? 0 : Math.max(0, left * image.width - spotMargin);
    },
    [image, left, top],
  );

  const pageLabel = t("reader.bookmarkPage", { page: destination.page });
  return (
    <LinkPreview
      anchor={anchor}
      label={t("reader.linkPreview", { place: pageLabel })}
      goLabel={t("reader.goTo", { place: pageLabel })}
      onGo={onGo}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div ref={showSpot} className="pdf-link-preview-frame">
        {image ? (
          <div
            ref={pageRef}
            className="pdf-link-preview-page"
            style={{ width: image.width, height: image.height }}
          />
        ) : (
          <div className="pdf-link-preview-placeholder" />
        )}
      </div>
    </LinkPreview>
  );
}
