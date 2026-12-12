import { useCallback } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { previewWidth, usePdfPagePreview, type PreviewCache } from "./usePdfPagePreview";

type PdfPagePreviewProps = {
  document: PDFDocumentProxy | null;
  cache: PreviewCache;
  pageNumber: number;
  label: string;
};

export function PdfPagePreview({ document, cache, pageNumber, label }: PdfPagePreviewProps) {
  const image = usePdfPagePreview(document, cache, pageNumber);

  // A new image gives a new ref, so React draws it on the canvas again.
  const drawImage = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      const context = canvas?.getContext("2d");
      if (!image || !context) {
        return;
      }
      context.canvas.width = image.width;
      context.canvas.height = image.height;
      context.drawImage(image, 0, 0);
    },
    [image],
  );

  return (
    <>
      <div className="reader-slider-preview" style={{ width: previewWidth }}>
        {image ? (
          <canvas
            ref={drawImage}
            style={{ width: previewWidth, height: (previewWidth * image.height) / image.width }}
          />
        ) : (
          <div className="reader-slider-preview-placeholder" />
        )}
      </div>
      <span className="reader-slider-hover-label">{label}</span>
    </>
  );
}
