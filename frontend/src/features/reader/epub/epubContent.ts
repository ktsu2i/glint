import { collapse as collapseCFI, compare as compareCFI } from "foliate-js/epubcfi.js";
import type { FoliateTocItem } from "foliate-js/view.js";
import type {
  EpubBookmark,
  EpubFont,
  EpubHighlight,
  EpubSpacing,
  HighlightColor,
  ReaderSettings,
} from "../api";
import { isTextNode } from "../../../shared/lib/text";

export const EPUB_MIN_FONT_SCALE = 80;
export const EPUB_MAX_FONT_SCALE = 200;
export const EPUB_FONT_SCALE_STEP = 10;

export type EpubTheme = "light" | "dark";

const markupTypes = new Set(["application/xhtml+xml", "text/html", "image/svg+xml"]);
const activeElements = "script, iframe, object, embed, frame, frameset, meta[http-equiv]";

export function stripActiveContent(markup: string, type: string): string {
  const parser = new DOMParser();
  let documentType: DOMParserSupportedType =
    type === "text/html" || type === "image/svg+xml" ? type : "application/xhtml+xml";
  let doc = parser.parseFromString(markup, documentType);
  if (documentType !== "text/html" && doc.querySelector("parsererror") !== null) {
    documentType = "text/html";
    doc = parser.parseFromString(markup, documentType);
  }
  for (const element of doc.querySelectorAll(activeElements)) {
    element.remove();
  }
  for (const element of doc.querySelectorAll("*")) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const isHandler = name.startsWith("on");
      const isScriptUrl =
        (name === "href" || name.endsWith(":href") || name === "src" || name === "action") &&
        /^\s*javascript:/i.test(attribute.value);
      if (isHandler || isScriptUrl) {
        element.removeAttributeNode(attribute);
      }
    }
  }
  if (documentType === "text/html") {
    return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
  }
  return new XMLSerializer().serializeToString(doc);
}

function eventDetail(event: Event): object | null {
  if (!(event instanceof CustomEvent)) {
    return null;
  }
  const detail: unknown = event.detail;
  return typeof detail === "object" && detail !== null ? detail : null;
}

export function guardEpubContent(target: EventTarget) {
  target.addEventListener("load", (event) => {
    const detail = eventDetail(event);
    if (detail !== null && "isScript" in detail && detail.isScript === true) {
      Reflect.set(detail, "allow", false);
    }
  });
  target.addEventListener("data", (event) => {
    const detail = eventDetail(event);
    if (detail === null || !("type" in detail) || !("data" in detail)) {
      return;
    }
    const { type, data } = detail;
    if (typeof type !== "string" || !markupTypes.has(type)) {
      return;
    }
    Reflect.set(
      detail,
      "data",
      Promise.resolve(data).then((value: unknown) =>
        typeof value === "string" ? stripActiveContent(value, type) : value,
      ),
    );
  });
}

// Latin text falls back to the Japanese face for the characters the first font lacks.
const epubFontFamilies: Record<Exclude<EpubFont, "original">, string> = {
  serif: `ui-serif, "Hiragino Mincho ProN", "YuMincho", serif`,
  sans: `system-ui, "Hiragino Sans", "YuGothic", sans-serif`,
};

const epubLineHeights: Record<Exclude<EpubSpacing, "normal">, string> = {
  narrow: "1.45",
  wide: "2.1",
};

// The space beside the text, as foliate-js's gap: a share of the reader's width.
const epubGaps: Record<EpubSpacing, string> = {
  narrow: "3%",
  normal: "6%",
  wide: "11%",
};

export function epubGap(margin: EpubSpacing): string {
  return epubGaps[margin];
}

function typographyStyles({ epubFont, epubLineHeight }: ReaderSettings): string {
  let css = "";
  if (epubFont !== "original") {
    // Code keeps its own monospaced face.
    css += `body, body *:not(pre, code, kbd, samp, pre *, code *) {
  font-family: ${epubFontFamilies[epubFont]} !important;
}
`;
  }
  if (epubLineHeight === "normal") {
    // The standard spacing gives way to the book's own.
    css += "p, li, blockquote, dd { line-height: 1.7; }\n";
  } else {
    css += `body, p, div, li, blockquote, dd { line-height: ${epubLineHeights[epubLineHeight]} !important; }\n`;
  }
  return css;
}

export function epubStyles(settings: ReaderSettings, theme: EpubTheme): string {
  const base = `
html {
  font-size: ${settings.epubFontScale}% !important;
  background: transparent !important;
  -webkit-text-size-adjust: none;
}
body { background: transparent !important; }
p, li, blockquote, dd { widows: 2; orphans: 2; }
${typographyStyles(settings)}pre {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere !important;
}
::selection { background: rgb(112 141 145 / 32%); }
`;
  if (theme !== "dark") {
    return `${base}html { color-scheme: light; color: #20252a; }\n`;
  }
  return `${base}
html { color-scheme: dark; color: #e1e5e2 !important; }
body, body *:not(img):not(svg):not(svg *):not(video):not(canvas) {
  color: inherit !important;
  background-color: transparent !important;
  border-color: rgb(255 255 255 / 18%) !important;
}
a, a * { color: #9cc1c5 !important; }
pre, code { background-color: rgb(255 255 255 / 5%) !important; }
img { background: #f7f7f3; }
`;
}

export type EpubTocLine = {
  key: string;
  label: string;
  href: string;
  depth: number;
};

export function flattenToc(
  items: FoliateTocItem[] | null | undefined,
  depth = 0,
  prefix = "",
): EpubTocLine[] {
  const lines: EpubTocLine[] = [];
  for (const [position, item] of (items ?? []).entries()) {
    const key = `${prefix}${position}`;
    if (item.href) {
      lines.push({ key, label: (item.label ?? "").trim(), href: item.href, depth });
    }
    lines.push(...flattenToc(item.subitems, depth + 1, `${key}.`));
  }
  return lines;
}

export const defaultReaderSettings: ReaderSettings = {
  epubFontScale: 100,
  epubFont: "original",
  epubLineHeight: "normal",
  epubMargin: "normal",
};

export const epubHighlightFills: Record<HighlightColor, string> = {
  yellow: "#ffd000",
  green: "#4cc552",
  pink: "#ff5ca0",
  purple: "#9664ff",
};

export function sortEpubHighlights(highlights: EpubHighlight[]): EpubHighlight[] {
  return highlights.toSorted((a, b) => {
    if (a.location.section !== b.location.section) {
      return a.location.section - b.location.section;
    }
    return compareCFI(a.location.cfi, b.location.cfi) || a.id - b.id;
  });
}

export function sortEpubBookmarks(bookmarks: EpubBookmark[]): EpubBookmark[] {
  return bookmarks.toSorted((a, b) => {
    if (a.location.section !== b.location.section) {
      return a.location.section - b.location.section;
    }
    return compareCFI(a.location.cfi, b.location.cfi);
  });
}

export function pageStartCFI(pageCFI: string): string {
  return collapseCFI(pageCFI);
}

export function isCFIOnPage(cfi: string, pageCFI: string): boolean {
  try {
    const start = collapseCFI(pageCFI);
    const end = collapseCFI(pageCFI, true);
    if (compareCFI(start, end) === 0) {
      return compareCFI(cfi, start) === 0;
    }
    return compareCFI(start, cfi) <= 0 && compareCFI(cfi, end) < 0;
  } catch {
    return false;
  }
}

const speechBlockSelector =
  "p, div, li, dt, dd, h1, h2, h3, h4, h5, h6, blockquote, pre, figcaption, td, th, section, article, aside, header, footer";
// Ruby annotations repeat the reading of the text they sit on.
const speechSkipSelector = "rt, rp, script, style";

export function rangeSpeechText(range: Range): string {
  const root = range.commonAncestorContainer;
  // Only a document has no owner document, and a walker can walk another document.
  const doc = root.ownerDocument ?? document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  let lastBlock: Element | null = null;
  for (
    let node = isTextNode(root) ? root : walker.nextNode();
    isTextNode(node);
    node = walker.nextNode()
  ) {
    const parent = node.parentElement;
    if (!parent || parent.closest(speechSkipSelector) || !range.intersectsNode(node)) {
      continue;
    }
    const { data } = node;
    const end = node === range.endContainer ? range.endOffset : data.length;
    const start = node === range.startContainer ? range.startOffset : 0;
    const block = parent.closest(speechBlockSelector);
    if (lastBlock !== null && block !== lastBlock) {
      parts.push("\n");
    }
    lastBlock = block;
    // Line breaks in the markup are spaces on the page.
    parts.push(data.slice(start, end).replaceAll(/\s+/g, " "));
    if (isTextNode(root)) {
      break;
    }
  }
  return parts
    .join("")
    .replaceAll(/[^\S\n]+/g, " ")
    .replaceAll(/ *\n\s*/g, "\n")
    .trim();
}
