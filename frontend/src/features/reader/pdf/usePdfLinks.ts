import { useEffect, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { isOpenableLink } from "../common/links";

/** A web or email link on a page, placed as fractions of the page size. */
export type PdfLink = { url: string; x: number; y: number; width: number; height: number };

function isRect(value: unknown): value is [number, number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((item) => typeof item === "number" && Number.isFinite(item))
  );
}

function webLink(annotation: unknown): { url: string; rect: number[] } | null {
  if (typeof annotation !== "object" || annotation === null) {
    return null;
  }
  const subtype: unknown = Reflect.get(annotation, "subtype");
  const url: unknown = Reflect.get(annotation, "url");
  const rect: unknown = Reflect.get(annotation, "rect");
  if (subtype !== "Link" || typeof url !== "string" || !isOpenableLink(url) || !isRect(rect)) {
    return null;
  }
  return { url, rect };
}

export async function loadPdfLinks(page: PDFPageProxy): Promise<PdfLink[]> {
  const annotations: unknown[] = await page.getAnnotations({ intent: "display" });
  const viewport = page.getViewport({ scale: 1 });
  // Maps PDF user space to the page at scale 1, as convertToViewportPoint does.
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = viewport.transform;
  const links: PdfLink[] = [];
  for (const annotation of annotations) {
    const link = webLink(annotation);
    if (!link) {
      continue;
    }
    const { url } = link;
    const [px1 = 0, py1 = 0, px2 = 0, py2 = 0] = link.rect;
    const x1 = a * px1 + c * py1 + e;
    const y1 = b * px1 + d * py1 + f;
    const x2 = a * px2 + c * py2 + e;
    const y2 = b * px2 + d * py2 + f;
    const left = Math.max(0, Math.min(x1, x2));
    const top = Math.max(0, Math.min(y1, y2));
    const right = Math.min(viewport.width, Math.max(x1, x2));
    const bottom = Math.min(viewport.height, Math.max(y1, y2));
    if (right <= left || bottom <= top) {
      continue;
    }
    links.push({
      url,
      x: left / viewport.width,
      y: top / viewport.height,
      width: (right - left) / viewport.width,
      height: (bottom - top) / viewport.height,
    });
  }
  return links;
}

/** Loads the web and email links of the pages on screen, keyed by page number. */
export function usePdfLinks(document: PDFDocumentProxy | null, pageNumbers: number[]) {
  const [links, setLinks] = useState<ReadonlyMap<number, PdfLink[]>>(new Map());
  const key = pageNumbers.join(",");

  useEffect(() => {
    if (!document || key === "") {
      return;
    }
    let active = true;
    const pages = key.split(",").map(Number);
    const load = async () => {
      const entries = await Promise.all(
        pages.map(async (pageNumber) => {
          try {
            const pageLinks = await loadPdfLinks(await document.getPage(pageNumber));
            return [pageNumber, pageLinks] as const;
          } catch (reason) {
            console.warn("Reading the links on a PDF page failed", reason);
            const noLinks: PdfLink[] = [];
            return [pageNumber, noLinks] as const;
          }
        }),
      );
      if (active) {
        setLinks(new Map(entries));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [document, key]);

  return links;
}
