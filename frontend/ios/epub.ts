// The EPUB page of the iOS app. It runs in a WKWebView, renders the book with
// foliate-js, and talks to Swift through `window.glint` and the `glint` message handler.
// Content guarding, styles, and notes are shared with the desktop reader.
import type { FoliateLinkDetail, View } from "foliate-js/view.js";
import { compare as compareCFI } from "foliate-js/epubcfi.js";
import type { HighlightColor, ReaderSettings } from "../src/features/reader/api";
import { isOpenableLink } from "./links";
import {
  epubGap,
  epubHighlightFills,
  epubStyles,
  flattenToc,
  guardEpubContent,
  isCFIOnPage,
  pageStartCFI,
  rangeSpeechText,
  type EpubTheme,
} from "../src/features/reader/epub/epubContent";
import { createFoliateView, type HighlightDrawer } from "../src/features/reader/epub/foliate";
import { isNoteReference, loadNote } from "../src/features/reader/epub/footnote";
import { tocLabelAt } from "../src/features/reader/epub/sectionAt";

type Highlight = { cfi: string; section: number; color: HighlightColor };
type Bookmark = { cfi: string; section: number };

type Display = { settings: ReaderSettings; theme: EpubTheme; spread: boolean };

type OpenOptions = Display & {
  url: string;
  cfi: string;
  section: number;
  highlights: Highlight[];
  bookmarks: Bookmark[];
};

type Message = { type: string } & Record<string, unknown>;

type MessageHandler = { postMessage: (message: Message) => void };

const tapSlop = 10;
const tapDuration = 350;

let view: View | null = null;
let drawHighlight: HighlightDrawer | null = null;
let highlights: Highlight[] = [];
let bookmarks: Bookmark[] = [];
let pageRange: Range | null = null;
let pageCFI = "";
let fraction = 0;
let selecting = false;
let annotationHit = false;

function post(message: Message) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- WKWebView adds this object.
  const host = window as { webkit?: { messageHandlers: { glint?: MessageHandler } } };
  host.webkit?.messageHandlers.glint?.postMessage(message);
}

function pageBookmarks(): string[] {
  return pageCFI
    ? bookmarks.filter((entry) => isCFIOnPage(entry.cfi, pageCFI)).map((entry) => entry.cfi)
    : [];
}

function sortedCFIs(entries: Bookmark[]): string[] {
  return entries
    .toSorted((a, b) => a.section - b.section || compareCFI(a.cfi, b.cfi))
    .map((entry) => entry.cfi);
}

function selectionOf(doc: Document): Range | null {
  const selection = doc.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  return selection.toString().trim() === "" ? null : selection.getRangeAt(0);
}

function reportSelection(doc: Document, index: number) {
  const range = selectionOf(doc);
  if (range && view) {
    selecting = true;
    post({
      type: "selection",
      cfi: view.getCFI(index, range),
      text: rangeSpeechText(range).replaceAll(/\s+/g, " "),
      section: index + 1,
    });
  } else if (selecting) {
    selecting = false;
    post({ type: "selectionCleared" });
  }
}

/** Books run in their own frames, so their nodes are no instances of this page's classes. */
function isInLink(target: EventTarget | null): boolean {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- touches only target nodes.
  const node = target as Element | Text | null;
  const element = node && "closest" in node ? node : node?.parentElement;
  return (element?.closest("a[href]") ?? null) !== null;
}

/**
 * Reports taps that hit neither a link nor a selection. foliate-js settles on the nearest page
 * after every touch, which would undo a turn that is still sliding, so it only gets to see
 * touches that move.
 */
function followTaps(doc: Document) {
  let dragging = false;
  let start: { x: number; y: number; time: number; selecting: boolean } | null = null;
  doc.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.touches.length === 1 ? event.touches[0] : undefined;
      dragging = !touch;
      start = touch
        ? { x: touch.screenX, y: touch.screenY, time: event.timeStamp, selecting }
        : null;
    },
    { passive: true },
  );
  const isStill = (touch: Touch | undefined) =>
    touch !== undefined &&
    start !== null &&
    Math.hypot(touch.screenX - start.x, touch.screenY - start.y) <= tapSlop;
  doc.addEventListener(
    "touchmove",
    (event) => {
      dragging ||= !isStill(event.changedTouches[0]);
      if (!dragging) {
        event.stopImmediatePropagation();
      }
    },
    { capture: true, passive: true },
  );
  const endTouch = (event: TouchEvent) => {
    const began = start;
    start = null;
    if (dragging) {
      return;
    }
    event.stopImmediatePropagation();
    if (
      !began ||
      began.selecting ||
      event.timeStamp - began.time > tapDuration ||
      isInLink(event.target)
    ) {
      return;
    }
    // A tap on a highlight is reported by foliate-js on the click that follows.
    annotationHit = false;
    window.setTimeout(() => {
      if (!annotationHit && !selectionOf(doc)) {
        post({ type: "tap" });
      }
    }, 60);
  };
  doc.addEventListener("touchend", endTouch, { capture: true });
}

/** foliate-js ignores a turn while another one slides, so turns wait for each other. */
let turns: Promise<unknown> = Promise.resolve();

function turn(move: () => unknown): Promise<unknown> {
  turns = turns.then(move, move);
  return turns;
}

async function followLink(detail: FoliateLinkDetail) {
  if (!view) {
    return;
  }
  if (view.book && isNoteReference(detail.a)) {
    const paragraphs = await loadNote(view.book, detail.href).catch(() => null);
    if (paragraphs) {
      post({ type: "note", paragraphs, href: detail.href });
      return;
    }
  }
  post({ type: "jump" });
  await view.goTo(detail.href);
}

function applyDisplay({ settings, theme, spread }: Display) {
  const renderer = view?.renderer;
  if (!renderer) {
    return;
  }
  renderer.setAttribute("max-column-count", spread ? "2" : "1");
  renderer.setStyles(epubStyles(settings, theme));
  if (renderer.getAttribute("gap") !== epubGap(settings.epubMargin)) {
    renderer.setAttribute("gap", epubGap(settings.epubMargin));
    renderer.render();
  }
}

function listen(foliate: View) {
  foliate.addEventListener("relocate", ({ detail }) => {
    // The first report of a section can come before its pages are counted.
    fraction = Number.isFinite(detail.fraction) ? detail.fraction : fraction;
    pageRange = detail.range ?? null;
    pageCFI = detail.cfi;
    post({
      type: "relocate",
      cfi: detail.cfi,
      startCFI: pageStartCFI(detail.cfi),
      fraction,
      section: (detail.section?.current ?? 0) + 1,
      sectionCount: detail.section?.total ?? 0,
      tocHref: detail.tocItem?.href ?? "",
      tocLabel: (detail.tocItem?.label ?? "").trim(),
      pageBookmarks: pageBookmarks(),
    });
  });
  foliate.addEventListener("load", ({ detail: { doc, index } }) => {
    let timer = 0;
    doc.addEventListener("selectionchange", () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => reportSelection(doc, index), 250);
    });
    followTaps(doc);
  });
  foliate.addEventListener("create-overlay", ({ detail: { index } }) => {
    for (const highlight of highlights) {
      if (highlight.section === index + 1) {
        void foliate.addAnnotation({ value: highlight.cfi });
      }
    }
  });
  foliate.addEventListener("draw-annotation", ({ detail: { draw, annotation } }) => {
    const highlight = highlights.find((entry) => entry.cfi === annotation.value);
    if (drawHighlight) {
      draw(drawHighlight, { color: epubHighlightFills[highlight?.color ?? "yellow"] });
    }
  });
  foliate.addEventListener("show-annotation", ({ detail }) => {
    annotationHit = true;
    post({ type: "annotation", cfi: detail.value });
  });
  foliate.addEventListener("link", (event) => {
    event.preventDefault();
    void followLink(event.detail);
  });
  foliate.addEventListener("external-link", (event) => {
    event.preventDefault();
    const href = event.detail.a.getAttribute("href") ?? "";
    if (isOpenableLink(href)) {
      post({ type: "external", url: href.trim() });
    }
  });
}

async function open(options: OpenOptions): Promise<void> {
  const created = await createFoliateView();
  const foliate = created.view;
  view = foliate;
  drawHighlight = created.drawHighlight;
  highlights = options.highlights;
  bookmarks = options.bookmarks;
  foliate.style.setProperty("--overlayer-highlight-opacity", "0.32");
  listen(foliate);
  document.body.append(foliate);

  const response = await fetch(options.url);
  await foliate.open(new File([await response.blob()], "book.epub"));
  if (foliate.book?.transformTarget) {
    guardEpubContent(foliate.book.transformTarget);
  }
  const renderer = foliate.renderer;
  if (renderer) {
    renderer.setAttribute("flow", "paginated");
    renderer.setAttribute("animated", "");
    renderer.setAttribute("margin", "56px");
    renderer.setAttribute("gap", epubGap(options.settings.epubMargin));
    renderer.setAttribute("max-inline-size", "720px");
  }
  applyDisplay(options);
  post({
    type: "opened",
    toc: flattenToc(foliate.book?.toc),
    rtl: foliate.book?.dir === "rtl",
    highlightOrder: sortedCFIs(highlights),
    bookmarkOrder: sortedCFIs(bookmarks),
    fractions: foliate.getSectionFractions(),
  });

  if (options.cfi) {
    await foliate.init({ lastLocation: options.cfi });
  } else if (options.section > 1) {
    await foliate.goTo(options.section - 1);
  } else {
    await foliate.init({ showTextStart: true });
  }
}

const api = {
  /** Resolves right away; failures and progress arrive as messages. */
  open(options: OpenOptions) {
    open(options).catch((reason: unknown) => {
      post({ type: "failed", reason: String(reason) });
    });
  },
  setDisplay: applyDisplay,
  next: () => turn(() => view?.next()),
  previous: () => turn(() => view?.prev()),
  left: () => view?.goLeft(),
  right: () => view?.goRight(),
  goTo: (target: string | number) => view?.goTo(target),
  goToFraction: (target: number) => view?.goToFraction(target),
  /** The chapter at a share of the book, for the label beside the slider. */
  labelAt: (target: number) => tocLabelAt(view, target),
  /** Redraws the highlights and returns their CFIs in reading order. */
  async setHighlights(next: Highlight[]): Promise<string[]> {
    const removed = highlights.filter((entry) => !next.some(({ cfi }) => cfi === entry.cfi));
    const changed = next.filter(
      (entry) => !highlights.some(({ cfi, color }) => cfi === entry.cfi && color === entry.color),
    );
    highlights = next;
    await Promise.all([
      ...removed.map(({ cfi }) => view?.deleteAnnotation({ value: cfi })),
      ...changed.map(({ cfi }) => view?.addAnnotation({ value: cfi })),
    ]);
    return sortedCFIs(next);
  },
  setBookmarks(next: Bookmark[]): { order: string[]; page: string[] } {
    bookmarks = next;
    return { order: sortedCFIs(next), page: pageBookmarks() };
  },
  clearSelection() {
    pageRange?.startContainer.ownerDocument?.getSelection()?.removeAllRanges();
  },
  speechText: () => (pageRange ? rangeSpeechText(pageRange) : ""),
  atEnd: () => view?.renderer?.atEnd === true,
  /** Goes to the first match in a section, or to the section when nothing matches. */
  async goToMatch(section: number, query: string): Promise<void> {
    if (!view) {
      return;
    }
    let target: string | number = section - 1;
    view.clearSearch();
    try {
      for await (const found of view.search({ query, index: section - 1 })) {
        if (found !== "done" && "cfi" in found) {
          target = found.cfi;
          break;
        }
      }
    } catch (reason) {
      console.warn("Searching the section failed", reason);
    }
    await view.goTo(target);
  },
};

Object.assign(window, { glint: api });
post({ type: "ready" });
