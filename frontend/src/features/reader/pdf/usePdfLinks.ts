import { useEffect, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { isOpenableLink } from "../common/links";

/** Where a link sits on its page, as fractions of the page size. */
type LinkBox = { x: number; y: number; width: number; height: number };

/** Where a link inside the document leads, with the spot on that page as fractions, if any. */
export type PdfDestination = { page: number; left: number | null; top: number | null };

type LinkTarget = { kind: "web"; url: string } | ({ kind: "page" } & PdfDestination);

/** A web or email link, or a link to another place in the document. */
export type PdfLink = LinkBox & LinkTarget;

type Transform = number[];
type RefProxy = Parameters<PDFDocumentProxy["getPageIndex"]>[0];

function isRect(value: unknown): value is [number, number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((item) => typeof item === "number" && Number.isFinite(item))
  );
}

function isRef(value: unknown): value is RefProxy {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "num") === "number" &&
    typeof Reflect.get(value, "gen") === "number"
  );
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Maps a point in PDF user space to the page at scale 1, as convertToViewportPoint does. */
function toViewport([a = 1, b = 0, c = 0, d = 1, e = 0, f = 0]: Transform, x: number, y: number) {
  return [a * x + c * y + e, b * x + d * y + f] as const;
}

function linkBox(rect: number[], transform: Transform, width: number, height: number) {
  const [px1 = 0, py1 = 0, px2 = 0, py2 = 0] = rect;
  const [x1, y1] = toViewport(transform, px1, py1);
  const [x2, y2] = toViewport(transform, px2, py2);
  const left = Math.max(0, Math.min(x1, x2));
  const top = Math.max(0, Math.min(y1, y2));
  const right = Math.min(width, Math.max(x1, x2));
  const bottom = Math.min(height, Math.max(y1, y2));
  if (right <= left || bottom <= top) {
    return null;
  }
  return {
    x: left / width,
    y: top / height,
    width: (right - left) / width,
    height: (bottom - top) / height,
  };
}

/** The left and top of the spot an explicit destination shows, in PDF user space. */
function destinationPoint(destination: unknown[]): [number | null, number | null] {
  const mode: unknown = destination[1];
  const name: unknown =
    typeof mode === "object" && mode !== null ? Reflect.get(mode, "name") : undefined;
  switch (name) {
    case "XYZ":
      return [finite(destination[2]), finite(destination[3])];
    case "FitH":
    case "FitBH":
      return [null, finite(destination[2])];
    case "FitV":
    case "FitBV":
      return [finite(destination[2]), null];
    case "FitR":
      return [finite(destination[2]), finite(destination[5])];
    default:
      return [null, null];
  }
}

function fraction(value: number, size: number): number {
  return Math.min(1, Math.max(0, value / size));
}

/** Finds the page and spot a link inside the document leads to, or null if it leads nowhere. */
export async function resolveDestination(
  document: PDFDocumentProxy,
  dest: unknown,
): Promise<PdfDestination | null> {
  let explicit = dest;
  if (typeof dest === "string") {
    explicit = (await document.getDestination(dest)) as unknown[] | null;
  }
  if (!Array.isArray(explicit) || explicit.length === 0) {
    return null;
  }
  const target: unknown = explicit[0];
  const index = isRef(target)
    ? await document.getPageIndex(target)
    : Number.isInteger(target)
      ? Number(target)
      : -1;
  const pageNumber = index + 1;
  if (pageNumber < 1 || pageNumber > document.numPages) {
    return null;
  }
  const [x, y] = destinationPoint(explicit);
  if (x === null && y === null) {
    return { page: pageNumber, left: null, top: null };
  }
  const viewport = (await document.getPage(pageNumber)).getViewport({ scale: 1 });
  const [vx, vy] = toViewport(viewport.transform, x ?? 0, y ?? 0);
  return {
    page: pageNumber,
    left: x === null ? null : fraction(vx, viewport.width),
    top: y === null ? null : fraction(vy, viewport.height),
  };
}

async function linkOf(
  document: PDFDocumentProxy,
  annotation: unknown,
): Promise<{ rect: number[]; link: LinkTarget } | null> {
  if (typeof annotation !== "object" || annotation === null) {
    return null;
  }
  const subtype: unknown = Reflect.get(annotation, "subtype");
  const rect: unknown = Reflect.get(annotation, "rect");
  if (subtype !== "Link" || !isRect(rect)) {
    return null;
  }
  const url: unknown = Reflect.get(annotation, "url");
  if (typeof url === "string") {
    return isOpenableLink(url) ? { rect, link: { kind: "web", url } } : null;
  }
  const dest: unknown = Reflect.get(annotation, "dest");
  if (dest === undefined || dest === null) {
    return null;
  }
  try {
    const destination = await resolveDestination(document, dest);
    return destination ? { rect, link: { kind: "page", ...destination } } : null;
  } catch (reason) {
    console.warn("Resolving a link in the PDF failed", reason);
    return null;
  }
}

export async function loadPdfLinks(
  document: PDFDocumentProxy,
  page: PDFPageProxy,
): Promise<PdfLink[]> {
  const annotations: unknown[] = await page.getAnnotations({ intent: "display" });
  const viewport = page.getViewport({ scale: 1 });
  const found = await Promise.all(annotations.map((annotation) => linkOf(document, annotation)));
  const links: PdfLink[] = [];
  for (const entry of found) {
    const box = entry && linkBox(entry.rect, viewport.transform, viewport.width, viewport.height);
    if (entry && box) {
      links.push({ ...box, ...entry.link });
    }
  }
  return links;
}

/** Loads the links of the pages on screen, keyed by page number. */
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
            const pageLinks = await loadPdfLinks(document, await document.getPage(pageNumber));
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
