import {
  act,
  fireEvent,
  render as renderBase,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Suspense, useState, type ComponentProps, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  addBookmark: vi.fn(),
  addHighlight: vi.fn(),
  changeHighlightColor: vi.fn(),
  changeHighlightNote: vi.fn(),
  getReaderSettings: vi.fn(),
  saveReaderSettings: vi.fn(),
  savePageLayout: vi.fn(),
  getPageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
  listBookmarks: vi.fn(),
  listHighlights: vi.fn(),
  openLink: vi.fn(),
  removeBookmark: vi.fn(),
  removeHighlight: vi.fn(),
  searchBook: vi.fn(),
  setWindowControlsVisible: vi.fn(),
}));

const foliate = vi.hoisted(() => ({
  createFoliateView: vi.fn(),
  views: [] as unknown[],
}));

vi.mock("../api", () => ({
  addBookmark: backend.addBookmark,
  addHighlight: backend.addHighlight,
  changeHighlightColor: backend.changeHighlightColor,
  changeHighlightNote: backend.changeHighlightNote,
  getReaderSettings: backend.getReaderSettings,
  saveReaderSettings: backend.saveReaderSettings,
  savePageLayout: backend.savePageLayout,
  listBookmarks: backend.listBookmarks,
  listHighlights: backend.listHighlights,
  openLink: backend.openLink,
  removeBookmark: backend.removeBookmark,
  removeHighlight: backend.removeHighlight,
  searchBook: backend.searchBook,
  setWindowControlsVisible: backend.setWindowControlsVisible,
}));
vi.mock("../../../shared/api/settings", () => ({
  getPageLayoutSettings: backend.getPageLayoutSettings,
  getReaderBarsSettings: backend.getReaderBarsSettings,
}));
vi.mock("./foliate", () => ({ createFoliateView: foliate.createFoliateView }));

function anchorTo(href: string): HTMLAnchorElement {
  const anchor = document.createElement("a");
  anchor.setAttribute("href", href);
  return anchor;
}

import { loadReaderPreferences } from "../common/readerPreferences";
import { EpubReader } from "./EpubReader";
import { I18nProvider } from "../../../shared/i18n/i18n";
import type { EpubBookmark, EpubBookmarkLocation, EpubHighlight, HighlightColor } from "../api";
import type { BookFile } from "../../../shared/api/books";

class FakeView extends HTMLElement {
  renderer = Object.assign(document.createElement("div"), {
    setStyles: vi.fn(),
    render: vi.fn(),
    atEnd: false,
  });
  book = {
    dir: "ltr",
    sections: [{}, {}, {}],
    toc: [
      { label: "Chapter One", href: "c1.xhtml", subitems: [{ label: "1.1", href: "c1.xhtml#a" }] },
      { label: "Chapter Two", href: "c2.xhtml" },
    ],
    transformTarget: new EventTarget(),
  };
  open = vi.fn(async () => {});
  close = vi.fn();
  init = vi.fn(async () => {});
  goTo = vi.fn(async () => {});
  goToFraction = vi.fn(async () => {});
  goLeft = vi.fn(async () => {});
  goRight = vi.fn(async () => {});
  next = vi.fn(async () => {});
  prev = vi.fn(async () => {});
  clearSearch = vi.fn();
  getCFI = vi.fn((_index: number, _range: Range) => "epubcfi(/6/2!/4/2,/1:0,/1:4)");
  getTOCItemOf = vi.fn(async (_target: string) => ({ label: "Chapter One" }));
  addAnnotation = vi.fn(async (annotation: { value: string }) => {
    this.dispatchEvent(
      new CustomEvent("draw-annotation", {
        detail: {
          annotation,
          draw: (_drawer: unknown, options: { color: string }) =>
            this.drawn.set(annotation.value, options.color),
        },
      }),
    );
  });
  deleteAnnotation = vi.fn(async (annotation: { value: string }) => {
    this.drawn.delete(annotation.value);
  });
  drawn = new Map<string, string>();
  search = vi.fn(async function* () {
    yield { cfi: "epubcfi(/6/4!/4/2)", excerpt: {} };
    yield "done" as const;
  });

  relocate(
    section: number,
    fraction: number,
    label = "Chapter One",
    page: { cfi?: string; range?: Range } = {},
  ) {
    act(() => {
      this.dispatchEvent(
        new CustomEvent("relocate", {
          detail: {
            fraction,
            section: { current: section, total: 3 },
            tocItem: { label, href: "c1.xhtml" },
            cfi: page.cfi ?? `epubcfi(/6/${(section + 1) * 2}!/4/2)`,
            range: page.range,
          },
        }),
      );
    });
  }

  loadSection(): Document {
    const doc = document.implementation.createHTMLDocument("section");
    doc.body.innerHTML = '<p id="text">Text</p><a id="link" href="c2.xhtml">Next</a>';
    act(() => {
      this.dispatchEvent(new CustomEvent("load", { detail: { doc, index: 0 } }));
    });
    return doc;
  }
}
customElements.define("fake-foliate-view", FakeView);

// Opens the reader the way the app does: its settings start loading with the book.
function TestEpubReader(props: Omit<ComponentProps<typeof EpubReader>, "preferences">) {
  const [preferences] = useState(loadReaderPreferences);
  return (
    <Suspense fallback={null}>
      <EpubReader {...props} preferences={preferences} />
    </Suspense>
  );
}

// The reader waits for its settings, so let React finish rendering it.
async function render(ui: ReactNode) {
  let result!: ReturnType<typeof renderBase>;
  await act(async () => {
    result = renderBase(ui, {
      wrapper: ({ children }) => <I18nProvider initialLanguage="ja">{children}</I18nProvider>,
    });
  });
  return result;
}

function makeBook(overrides: Partial<BookFile> = {}): BookFile {
  return {
    id: "epub-1",
    title: "Reflowable Guide",
    name: "guide.epub",
    url: "/book/epub-1",
    format: "epub",
    size: 10,
    initialPage: 1,
    indexedPageCount: 3,
    nextSegment: 4,
    coverStatus: "ready",
    ...overrides,
  };
}

async function openReader(initialSection = 1, onPageChange = vi.fn(), book = makeBook()) {
  await render(
    <TestEpubReader book={book} initialSection={initialSection} onPageChange={onPageChange} />,
  );
  await waitFor(() => expect(foliate.views).toHaveLength(1));
  const view = foliate.views[0] as FakeView;
  await waitFor(() => expect(view.init.mock.calls.length + view.goTo.mock.calls.length).toBe(1));
  return { view, onPageChange };
}

function chooseOption(group: string, option: string) {
  fireEvent.click(
    within(screen.getByRole("group", { name: group })).getByRole("button", { name: option }),
  );
}

async function clickNoteReference({ readable = true } = {}) {
  const { view } = await openReader();
  view.relocate(0, 0.1);
  const notes = new DOMParser().parseFromString(
    '<html><body><aside id="n1"><p>The note.</p></aside></body></html>',
    "text/html",
  );
  Object.assign(view.book, {
    sections: [{}, { createDocument: async () => notes }, {}],
    resolveHref: (href: string) =>
      readable && {
        index: 1,
        anchor: (doc: Document) => doc.querySelector(`#${href.split("#")[1] ?? ""}`),
      },
  });
  const doc = view.loadSection();
  doc.body.insertAdjacentHTML(
    "beforeend",
    '<p><sup><a id="ref" href="notes.xhtml#n1">1</a></sup></p>',
  );
  Object.defineProperty(doc, "defaultView", {
    configurable: true,
    value: {
      frameElement: document.createElement("iframe"),
      getComputedStyle: () => ({ verticalAlign: "baseline" }),
    },
  });
  const createRange = doc.createRange.bind(doc);
  doc.createRange = () =>
    Object.assign(createRange(), { getBoundingClientRect: () => new DOMRect(40, 400, 10, 12) });
  const link = new CustomEvent("link", {
    detail: { a: doc.querySelector("#ref"), href: "notes.xhtml#n1" },
    cancelable: true,
  });
  act(() => {
    view.dispatchEvent(link);
  });
  expect(link.defaultPrevented).toBe(true);
  return { view, doc };
}

/** The title of the open reader sheet, if any. */
function openSheetTitle() {
  return globalThis.document.querySelector(".reader-sheet")?.getAttribute("aria-label");
}

describe("EpubReader", () => {
  beforeEach(() => {
    window.localStorage.clear();
    foliate.views.length = 0;
    foliate.createFoliateView.mockReset().mockImplementation(async () => {
      const view = new FakeView();
      foliate.views.push(view);
      return { view, drawHighlight: vi.fn() };
    });
    backend.listHighlights.mockReset().mockResolvedValue([]);
    backend.listBookmarks.mockReset().mockResolvedValue([]);
    backend.addBookmark.mockReset();
    backend.removeBookmark.mockReset().mockResolvedValue(undefined);
    backend.addHighlight.mockReset();
    backend.changeHighlightColor.mockReset();
    backend.changeHighlightNote.mockReset();
    backend.removeHighlight.mockReset().mockResolvedValue(undefined);
    backend.searchBook.mockReset();
    backend.getReaderSettings.mockReset().mockResolvedValue({
      epubFontScale: 100,
      epubFont: "original",
      epubLineHeight: "normal",
      epubMargin: "normal",
    });
    backend.getPageLayoutSettings.mockReset().mockResolvedValue({ defaultLayout: "spread" });
    backend.getReaderBarsSettings.mockReset().mockResolvedValue({ showOnOpen: true });
    backend.savePageLayout.mockReset().mockResolvedValue(undefined);
    backend.saveReaderSettings.mockReset().mockImplementation(async (settings) => settings);
    backend.setWindowControlsVisible.mockReset().mockResolvedValue(undefined);
  });

  it("opens the book as pages and reports where the reader is", async () => {
    const { view, onPageChange } = await openReader();

    expect(view.open).toHaveBeenCalledWith("/book/epub-1");
    expect(view.renderer.getAttribute("flow")).toBe("paginated");
    expect(view.renderer.getAttribute("max-column-count")).toBe("2");
    expect(view.init).toHaveBeenCalledWith({ showTextStart: true });

    view.relocate(1, 0.42);
    expect(onPageChange).toHaveBeenLastCalledWith(2, 3, "epubcfi(/6/4!/4/2)");
    expect(screen.getByText("Chapter One · 42%")).toBeTruthy();
    expect(window.localStorage.length).toBe(0);

    view.relocate(1, Number.NaN);
    expect(screen.getByText("Chapter One · 42%")).toBeTruthy();
  });

  it("reopens on the page the library kept", async () => {
    const book = makeBook({ initialPage: 2, initialCfi: "epubcfi(/6/4!/4/10)" });
    const { view } = await openReader(2, vi.fn(), book);
    expect(view.init).toHaveBeenCalledWith({ lastLocation: "epubcfi(/6/4!/4/10)" });
  });

  it("opens the section a library search points at", async () => {
    const { view } = await openReader(3);
    expect(view.goTo).toHaveBeenCalledWith(2);
    expect(view.init).not.toHaveBeenCalled();
  });

  it("turns pages from the keyboard, inside the page as well", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(view.goRight).toHaveBeenCalledTimes(1);

    const doc = view.loadSection();
    act(() => {
      doc.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(view.goLeft).toHaveBeenCalledTimes(1);
  });

  it("shows and hides the bars from a click on the page, but not on a link", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const reader = screen.getByRole("region", { name: "EPUBリーダー" });
    const doc = view.loadSection();
    expect(reader.classList.contains("is-chrome-visible")).toBe(true);

    act(() => {
      doc.querySelector("#link")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(reader.classList.contains("is-chrome-visible")).toBe(true);

    act(() => {
      doc.querySelector("#text")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await waitFor(() => expect(reader.classList.contains("is-chrome-visible")).toBe(false));
  });

  it("closes a highlight's colors instead of the bars when the click lands on a highlight", async () => {
    const saved = highlight({ id: 4, cfi: "epubcfi(/6/2!/4/2,/1:0,/1:4)" });
    backend.listHighlights.mockResolvedValue([saved]);
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const reader = screen.getByRole("region", { name: "EPUBリーダー" });
    const doc = view.loadSection();
    await waitFor(() => expect(view.drawn.has(saved.location.cfi)).toBe(true));

    act(() => {
      doc.querySelector("#text")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      view.dispatchEvent(
        new CustomEvent("show-annotation", {
          detail: { value: saved.location.cfi, index: 0, range: selectInFrame(doc) },
        }),
      );
    });
    expect(await screen.findByRole("toolbar", { name: "ハイライト" })).toBeTruthy();
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
    expect(reader.classList.contains("is-chrome-visible")).toBe(true);
  });

  it("opens web links from the book in the default browser instead of a new window", async () => {
    backend.openLink.mockResolvedValue(undefined);
    const { view } = await openReader();
    const event = new CustomEvent("external-link", {
      cancelable: true,
      detail: { a: anchorTo("https://example.com/docs") },
    });
    view.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(backend.openLink).toHaveBeenCalledWith("https://example.com/docs");
  });

  it("ignores other external links from the book", async () => {
    const { view } = await openReader();
    const event = new CustomEvent("external-link", {
      cancelable: true,
      detail: { a: anchorTo("javascript:alert(1)") },
    });
    view.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    const bare = new CustomEvent("external-link", {
      cancelable: true,
      detail: { a: document.createElement("a") },
    });
    view.dispatchEvent(bare);
    expect(bare.defaultPrevented).toBe(true);
    expect(backend.openLink).not.toHaveBeenCalled();
  });

  it("guards the book's content before the first section loads", async () => {
    const { view } = await openReader();
    const script = { isScript: true, allow: true };
    view.book.transformTarget.dispatchEvent(new CustomEvent("load", { detail: script }));
    expect(script.allow).toBe(false);
  });

  it("jumps through the table of contents", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    const entry = screen.getByRole("button", { name: "1.1" });
    expect(entry.style.paddingLeft).toBe("24px");
    expect(screen.getByRole("button", { name: "Chapter One" }).className).toContain("is-active");
    fireEvent.click(entry);
    expect(view.goTo).toHaveBeenCalledWith("c1.xhtml#a");
  });

  it("goes back to where a jump started and forward again", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1, "Chapter One", { cfi: "epubcfi(/6/2!/4/2)" });
    expect(screen.queryByRole("button", { name: /に戻る/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    fireEvent.click(screen.getByRole("button", { name: "Chapter Two" }));
    view.relocate(1, 0.6, "Chapter Two", { cfi: "epubcfi(/6/4!/4/2)" });

    fireEvent.click(screen.getByRole("button", { name: "Chapter Oneに戻る" }));
    expect(view.goTo).toHaveBeenLastCalledWith("epubcfi(/6/2!/4/2)");
    view.relocate(0, 0.1, "Chapter One", { cfi: "epubcfi(/6/2!/4/2)" });

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "]", metaKey: true }));
    });
    expect(view.goTo).toHaveBeenLastCalledWith("epubcfi(/6/4!/4/2)");
    view.relocate(1, 0.6, "Chapter Two", { cfi: "epubcfi(/6/4!/4/2)" });

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "[", metaKey: true }));
    });
    expect(view.goTo).toHaveBeenLastCalledWith("epubcfi(/6/2!/4/2)");
    view.relocate(0, 0.1, "Chapter One", { cfi: "epubcfi(/6/2!/4/2)" });
    expect(screen.getByRole("button", { name: "Chapter Twoに進む" })).toBeTruthy();
  });

  it("records a link inside the book as a jump, named by progress outside a section", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1, "", { cfi: "epubcfi(/6/2!/4/2)" });

    act(() => {
      view.dispatchEvent(
        new CustomEvent("link", {
          detail: { a: document.createElement("a"), href: "c2.xhtml" },
          cancelable: true,
        }),
      );
    });
    view.relocate(1, 0.6, "Chapter Two", { cfi: "epubcfi(/6/4!/4/2)" });

    expect(screen.getByRole("button", { name: "10%に戻る" })).toBeTruthy();
  });

  it("shows a note next to its reference instead of moving to it", async () => {
    const { view } = await clickNoteReference();
    const note = await screen.findByRole("dialog", { name: "注" });

    expect(note.textContent).toContain("The note.");
    expect(view.goTo).not.toHaveBeenCalledWith("notes.xhtml#n1");

    fireEvent.click(screen.getByRole("button", { name: "注の位置へ移動" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(view.goTo).toHaveBeenCalledWith("notes.xhtml#n1");
    view.relocate(1, 0.6, "Notes");
    expect(screen.getByRole("button", { name: /に戻る$/ })).toBeTruthy();
  });

  it("follows a note reference whose note cannot be read", async () => {
    const { view } = await clickNoteReference({ readable: false });

    await waitFor(() => expect(view.goTo).toHaveBeenCalledWith("notes.xhtml#n1"));
    expect(screen.queryByRole("dialog")).toBeNull();
    view.relocate(1, 0.6, "Notes");
    expect(screen.getByRole("button", { name: /に戻る$/ })).toBeTruthy();
  });

  it("closes a note with Escape", async () => {
    await clickNoteReference();
    await screen.findByRole("dialog");

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes a note on a click on the page, without hiding the bars", async () => {
    const { doc } = await clickNoteReference();
    await screen.findByRole("dialog");
    const reader = screen.getByRole("region", { name: "EPUBリーダー" });

    act(() => {
      doc.querySelector("#text")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(reader.classList.contains("is-chrome-visible")).toBe(true);
  });

  it("keeps a note open while the page stays, and closes it when the page turns", async () => {
    const { view } = await clickNoteReference();
    await screen.findByRole("dialog");

    // The same place reported again, as when the layout settles.
    view.relocate(0, 0.1);
    expect(screen.getByRole("dialog")).toBeTruthy();

    view.relocate(0, 0.2, "Chapter One", { cfi: "epubcfi(/6/2!/4/40)" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("searches the book and lands on the match", async () => {
    backend.searchBook.mockResolvedValue([
      {
        pageNumber: 2,
        location: "spine:1",
        headingPath: "Chapter Two",
        excerpt: "a channel",
        matchCount: 1,
      },
    ]);
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.click(screen.getByRole("button", { name: "本の中を検索" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "channel" } });
    fireEvent.submit(screen.getByRole("search"));

    fireEvent.click(await screen.findByRole("button", { name: "Chapter Twoへ移動" }));
    expect(backend.searchBook).toHaveBeenCalledWith("epub-1", "channel");
    await waitFor(() => expect(view.goTo).toHaveBeenCalledWith("epubcfi(/6/4!/4/2)"));
    expect(view.search).toHaveBeenCalledWith({ query: "channel", index: 1 });
  });

  it("changes the text size and keeps it", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    fireEvent.click(screen.getByRole("button", { name: "文字を大きく" }));
    expect(screen.getByText("110%")).toBeTruthy();
    expect(view.renderer.setStyles).toHaveBeenLastCalledWith(
      expect.stringContaining("font-size: 110%"),
    );
    expect(backend.saveReaderSettings).toHaveBeenLastCalledWith({
      epubFontScale: 110,
      epubFont: "original",
      epubLineHeight: "normal",
      epubMargin: "normal",
    });
  });

  it("changes the font, line spacing, and margins and keeps them", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));

    chooseOption("フォント", "ゴシック");
    expect(view.renderer.setStyles).toHaveBeenLastCalledWith(
      expect.stringContaining("Hiragino Sans"),
    );
    chooseOption("行間", "広め");
    expect(view.renderer.setStyles).toHaveBeenLastCalledWith(
      expect.stringContaining("line-height: 2.1 !important"),
    );
    expect(view.renderer.render).not.toHaveBeenCalled();
    chooseOption("余白", "狭め");
    expect(view.renderer.getAttribute("gap")).toBe("3%");
    expect(view.renderer.render).toHaveBeenCalledOnce();
    expect(backend.saveReaderSettings).toHaveBeenLastCalledWith({
      epubFontScale: 100,
      epubFont: "sans",
      epubLineHeight: "wide",
      epubMargin: "narrow",
    });
    expect(
      within(screen.getByRole("group", { name: "行間" }))
        .getByRole("button", { name: "広め" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("opens with the saved text settings and the default layout", async () => {
    backend.getReaderSettings.mockResolvedValue({
      epubFontScale: 130,
      epubFont: "serif",
      epubLineHeight: "normal",
      epubMargin: "wide",
    });
    backend.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "single" });
    const { view } = await openReader();

    expect(view.renderer.getAttribute("max-column-count")).toBe("1");
    expect(view.renderer.getAttribute("gap")).toBe("11%");
    await waitFor(() =>
      expect(view.renderer.setStyles).toHaveBeenLastCalledWith(
        expect.stringMatching(/font-size: 130%[\s\S]*Hiragino Mincho ProN/),
      ),
    );
    expect(backend.saveReaderSettings).not.toHaveBeenCalled();
    expect(backend.savePageLayout).not.toHaveBeenCalled();
  });

  it("opens in the layout saved for the book over the default", async () => {
    const { view } = await openReader(1, vi.fn(), makeBook({ pageLayout: "single" }));

    expect(view.renderer.getAttribute("max-column-count")).toBe("1");
  });

  it("explains when the book cannot be opened", async () => {
    foliate.createFoliateView.mockImplementation(async () => {
      const view = new FakeView();
      view.open.mockRejectedValue(new Error("broken"));
      foliate.views.push(view);
      return { view, drawHighlight: vi.fn() };
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await render(<TestEpubReader book={makeBook()} onPageChange={vi.fn()} />);
    expect((await screen.findByRole("alert")).textContent).toBe("EPUBを開けませんでした。");
  });

  it("switches between single pages and spreads, and keeps the choice for the book", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    expect(view.renderer.getAttribute("max-column-count")).toBe("2");

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    fireEvent.click(screen.getByRole("button", { name: "片開き" }));
    expect(view.renderer.getAttribute("max-column-count")).toBe("1");
    expect(backend.savePageLayout).toHaveBeenLastCalledWith("epub-1", "single");
    expect(backend.saveReaderSettings).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "片開き" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("draws saved highlights in their colors and lists them", async () => {
    backend.listHighlights.mockResolvedValue([
      highlight({ id: 2, section: 2, color: "green", cfi: "epubcfi(/6/4!/4/2,/1:0,/1:3)" }),
      highlight({ id: 1, section: 1, color: "pink", cfi: "epubcfi(/6/2!/4/2,/1:0,/1:3)" }),
    ]);
    const { view } = await openReader();
    view.relocate(0, 0.1);

    await waitFor(() => expect(view.drawn.size).toBe(2));
    expect(view.drawn.get("epubcfi(/6/2!/4/2,/1:0,/1:3)")).toBe("#ff5ca0");

    fireEvent.click(screen.getByRole("button", { name: "ハイライトを開く" }));
    const links = await screen.findAllByRole("button", { name: /Chapter Oneのハイライトへ移動/ });
    expect(links.map((link) => link.textContent)).toEqual(["Chapter Onefirst", "Chapter Onefirst"]);
    fireEvent.click(links[0] as HTMLElement);
    expect(view.goTo).toHaveBeenCalledWith("epubcfi(/6/2!/4/2,/1:0,/1:3)");
  });

  it("highlights the selected text in the chosen color", async () => {
    const saved = highlight({ id: 9, color: "yellow", cfi: "epubcfi(/6/2!/4/2,/1:0,/1:4)" });
    backend.addHighlight.mockResolvedValue(saved);
    const { view } = await openReader();
    view.relocate(0, 0.1, "Chapter One");
    const doc = view.loadSection();
    selectInFrame(doc);

    act(() => {
      doc.dispatchEvent(new MouseEvent("mouseup"));
    });
    fireEvent.click(await screen.findByRole("button", { name: "黄色でハイライト" }));

    await waitFor(() =>
      expect(backend.addHighlight).toHaveBeenCalledWith("epub-1", {
        location: { kind: "epub", section: 1, cfi: "epubcfi(/6/2!/4/2,/1:0,/1:4)" },
        pageCount: 3,
        color: "yellow",
        text: "Text",
      }),
    );
    await waitFor(() => expect(view.drawn.get(saved.location.cfi)).toBe("#ffd000"));
    expect(screen.queryByRole("toolbar", { name: "選択した文章をハイライト" })).toBeNull();
  });

  it("recolors and removes a highlight clicked on the page", async () => {
    const saved = highlight({ id: 3, color: "yellow", cfi: "epubcfi(/6/2!/4/2,/1:0,/1:4)" });
    backend.listHighlights.mockResolvedValue([saved]);
    backend.changeHighlightColor.mockResolvedValue("purple");
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const doc = view.loadSection();
    await waitFor(() => expect(view.drawn.get(saved.location.cfi)).toBe("#ffd000"));

    act(() => {
      view.dispatchEvent(
        new CustomEvent("show-annotation", {
          detail: { value: saved.location.cfi, index: 0, range: selectInFrame(doc) },
        }),
      );
    });
    fireEvent.click(await screen.findByRole("button", { name: "紫に変更" }));
    await waitFor(() => expect(view.drawn.get(saved.location.cfi)).toBe("#9664ff"));
    expect(backend.changeHighlightColor).toHaveBeenCalledWith("epub-1", 3, "purple");

    backend.changeHighlightNote.mockResolvedValue("見返す");
    fireEvent.click(screen.getByRole("button", { name: "メモを追加" }));
    fireEvent.change(screen.getByRole("textbox", { name: "メモ" }), {
      target: { value: "見返す" },
    });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "メモ" }), {
      key: "Enter",
      metaKey: true,
    });
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "メモ" })).toHaveProperty("value", "見返す"),
    );
    expect(backend.changeHighlightNote).toHaveBeenCalledWith("epub-1", 3, "見返す");

    fireEvent.click(screen.getByRole("button", { name: "ハイライトを削除" }));
    await waitFor(() => expect(view.drawn.has(saved.location.cfi)).toBe(false));
    expect(backend.removeHighlight).toHaveBeenCalledWith("epub-1", 3);
  });

  it("bookmarks the page and lists the bookmark", async () => {
    const pageCFI = "epubcfi(/6/4!/4,/2/1:0,/10/1:5)";
    backend.addBookmark.mockImplementation(
      async (_bookId: string, location: EpubBookmarkLocation) => ({
        location,
        createdAt: "2026-11-26T00:00:00Z",
      }),
    );
    const place = {
      kind: "epub",
      section: 2,
      cfi: "epubcfi(/6/4!/4/2/1:0)",
      progress: 0.42,
    } as const;
    const { view } = await openReader();
    view.relocate(1, 0.42, "Chapter Two", { cfi: pageCFI });

    fireEvent.click(screen.getByRole("button", { name: "このページをブックマークに保存" }));
    await waitFor(() => expect(backend.addBookmark).toHaveBeenCalledWith("epub-1", place, 3));
    expect(
      await screen.findByRole("button", { name: "このページのブックマークを削除" }),
    ).toBeTruthy();
    const marker = screen.getByRole("button", { name: "セクション 2 · 42%のブックマークへ移動" });
    expect(marker.getAttribute("aria-current")).toBe("page");

    view.relocate(1, 0.45, "Chapter Two", { cfi: "epubcfi(/6/4!/4,/10/1:5,/14/1:0)" });
    expect(screen.getByRole("button", { name: "このページをブックマークに保存" })).toBeTruthy();

    view.relocate(1, 0.42, "Chapter Two", { cfi: pageCFI });
    fireEvent.click(screen.getByRole("button", { name: "このページのブックマークを削除" }));
    await waitFor(() => expect(backend.removeBookmark).toHaveBeenCalledWith("epub-1", place));
    expect(
      await screen.findByRole("button", { name: "このページをブックマークに保存" }),
    ).toBeTruthy();
  });

  it("lists saved bookmarks and goes to them", async () => {
    backend.listBookmarks.mockResolvedValue([
      bookmark({ section: 1, cfi: "epubcfi(/6/2!/4/8/1:0)", progress: 0.1 }),
      bookmark({ section: 3, cfi: "epubcfi(/6/6!/4/2/1:0)", progress: 0.8 }),
    ]);
    const { view } = await openReader();
    view.relocate(0, 0.05);

    fireEvent.click(screen.getByRole("button", { name: "ブックマークを開く" }));
    const links = await screen.findAllByRole("button", { name: /Chapter Oneのブックマークへ移動/ });
    expect(links.map((link) => link.textContent)).toEqual(["Chapter One10%", "Chapter One80%"]);
    fireEvent.click(links[1] as HTMLElement);
    expect(view.goTo).toHaveBeenCalledWith("epubcfi(/6/6!/4/2/1:0)");

    fireEvent.click(screen.getAllByRole("button", { name: "Chapter Oneのブックマークを削除" })[0]!);
    await waitFor(() =>
      expect(backend.removeBookmark).toHaveBeenCalledWith("epub-1", {
        kind: "epub",
        section: 1,
        cfi: "epubcfi(/6/2!/4/8/1:0)",
        progress: 0.1,
      }),
    );
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: /Chapter Oneのブックマークへ移動/ }),
      ).toHaveLength(1),
    );
  });

  it("reads each page aloud and turns to the next one", async () => {
    const speech = stubSpeech();
    const { view } = await openReader();
    const doc = view.loadSection();
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    view.relocate(0, 0.1, "Chapter One", { range });

    fireEvent.click(screen.getByRole("button", { name: "読み上げを開始" }));
    await waitFor(() => expect(speech.spoken).toHaveLength(1));
    expect(speech.spoken[0]).toMatchObject({ text: "Text\nNext", lang: "ja-JP" });

    act(() => speech.spoken[0]!.finish());
    expect(view.next).toHaveBeenCalledTimes(1);

    view.renderer.atEnd = true;
    view.relocate(2, 1, "Chapter Two", { cfi: "epubcfi(/6/6!/4/2)", range });
    await waitFor(() => expect(speech.spoken).toHaveLength(2));
    act(() => speech.spoken[1]!.finish());
    expect(view.next).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("button", { name: "読み上げを開始" })).toBeTruthy();
  });

  it("bookmarks the page, reads aloud, and opens the View menu with their keys", async () => {
    const speech = stubSpeech();
    backend.addBookmark.mockImplementation(
      async (_bookId: string, location: EpubBookmarkLocation) => ({
        location,
        createdAt: "2026-12-14T00:00:00Z",
      }),
    );
    const { view } = await openReader();
    const doc = view.loadSection();
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    view.relocate(0, 0.1, "Chapter One", { cfi: "epubcfi(/6/2!/4,/2/1:0,/4/1:4)", range });

    fireEvent.keyDown(window, { key: "d", metaKey: true });
    await waitFor(() => expect(backend.addBookmark).toHaveBeenCalledOnce());

    fireEvent.keyDown(window, { key: "R", metaKey: true, shiftKey: true });
    await waitFor(() => expect(speech.spoken).toHaveLength(1));
    expect(await screen.findByRole("button", { name: "読み上げを停止" })).toBeTruthy();

    fireEvent.keyDown(window, { key: "L", metaKey: true, shiftKey: true });
    expect(screen.getByRole("dialog", { name: "表示" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "L", metaKey: true, shiftKey: true });
    expect(screen.queryByRole("dialog", { name: "表示" })).toBeNull();
  });

  it("stops reading without turning the page", async () => {
    const speech = stubSpeech();
    const { view } = await openReader();
    const doc = view.loadSection();
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    view.relocate(0, 0.1, "Chapter One", { range });

    fireEvent.click(screen.getByRole("button", { name: "読み上げを開始" }));
    await waitFor(() => expect(speech.spoken).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "読み上げを停止" }));
    expect(speech.cancel).toHaveBeenCalled();
    act(() => speech.spoken[0]!.finish());
    expect(view.next).not.toHaveBeenCalled();
  });

  it("waits for the book before turning pages or reporting a place", async () => {
    let finish!: (value: unknown) => void;
    foliate.createFoliateView.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const onPageChange = vi.fn();
    await render(<TestEpubReader book={makeBook()} onPageChange={onPageChange} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });

    const view = new FakeView();
    await act(async () => finish({ view, drawHighlight: vi.fn() }));
    await waitFor(() => expect(view.init).toHaveBeenCalled());
    expect(view.goRight).not.toHaveBeenCalled();

    act(() => {
      view.dispatchEvent(new CustomEvent("relocate", { detail: { fraction: 0, cfi: "a" } }));
    });
    expect(onPageChange).not.toHaveBeenCalled();
    expect(screen.getByText("0%", { selector: ".reader-status" })).toBeTruthy();
  });

  it("answers the keyboard: panels, page keys, Escape, and keys it leaves alone", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const reader = screen.getByRole("region", { name: "EPUBリーダー" });

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(screen.getByRole("searchbox")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("searchbox")).toBeNull();

    fireEvent.keyDown(window, { key: "T", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBe("目次");
    fireEvent.keyDown(window, { key: "B", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBe("ブックマーク");
    fireEvent.keyDown(window, { key: "H", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBe("ハイライト");
    fireEvent.keyDown(window, { key: "H", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBeUndefined();

    view.next.mockRejectedValueOnce(new Error("no next page"));
    fireEvent.keyDown(window, { key: "PageDown" });
    fireEvent.keyDown(window, { key: "PageUp" });
    fireEvent.keyDown(window, { key: "ArrowRight", ctrlKey: true });
    fireEvent.keyDown(window, { key: "x" });
    expect(view.next).toHaveBeenCalledOnce();
    expect(view.prev).toHaveBeenCalledOnce();
    expect(view.goRight).not.toHaveBeenCalled();

    expect(reader.classList.contains("is-chrome-visible")).toBe(false);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(reader.classList.contains("is-chrome-visible")).toBe(true);
  });

  it("clears a selection or a highlight's colors with Escape", async () => {
    const saved = highlight({ id: 4, cfi: "epubcfi(/6/2!/4/2,/1:0,/1:4)" });
    backend.listHighlights.mockResolvedValue([saved]);
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const doc = view.loadSection();
    selectInFrame(doc);

    act(() => {
      doc.dispatchEvent(new MouseEvent("mouseup"));
    });
    expect(await screen.findByRole("toolbar", { name: "選択した文章をハイライト" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("toolbar", { name: "選択した文章をハイライト" })).toBeNull();
    expect(doc.getSelection()?.removeAllRanges).toHaveBeenCalled();

    act(() => {
      view.dispatchEvent(
        new CustomEvent("show-annotation", {
          detail: { value: saved.location.cfi, index: 0, range: selectInFrame(doc) },
        }),
      );
    });
    expect(await screen.findByRole("toolbar", { name: "ハイライト" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("toolbar", { name: "ハイライト" })).toBeNull();
  });

  it("turns a page once per swipe of the wheel or trackpad", async () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const stage = globalThis.document.querySelector<HTMLElement>(".epub-stage")!;

    fireEvent.wheel(stage, { deltaY: 100, ctrlKey: true });
    fireEvent.wheel(stage, { deltaY: 30 });
    expect(view.next).not.toHaveBeenCalled();
    fireEvent.wheel(stage, { deltaY: 40 });
    expect(view.next).toHaveBeenCalledOnce();

    fireEvent.wheel(stage, { deltaX: -100, deltaY: 0 });
    expect(view.prev).not.toHaveBeenCalled();

    now.mockReturnValue(2000);
    fireEvent.wheel(stage, { deltaX: -100, deltaY: 10 });
    expect(view.prev).toHaveBeenCalledOnce();
  });

  it("leaves clicks on the page that end a selection or come from the page itself", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const reader = screen.getByRole("region", { name: "EPUBリーダー" });
    const doc = view.loadSection();

    act(() => {
      doc.dispatchEvent(new MouseEvent("click"));
    });
    selectInFrame(doc);
    act(() => {
      doc.querySelector("#text")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });

    expect(reader.classList.contains("is-chrome-visible")).toBe(true);
  });

  it("closes a highlight's colors, then a panel, with clicks on the page", async () => {
    const saved = highlight({ id: 4, cfi: "epubcfi(/6/2!/4/2,/1:0,/1:4)" });
    backend.listHighlights.mockResolvedValue([saved]);
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const doc = view.loadSection();
    const click = () =>
      act(() => {
        doc.querySelector("#text")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });

    act(() => {
      view.dispatchEvent(
        new CustomEvent("show-annotation", {
          detail: { value: saved.location.cfi, index: 0, range: selectInFrame(doc) },
        }),
      );
    });
    expect(await screen.findByRole("toolbar", { name: "ハイライト" })).toBeTruthy();
    doc.getSelection = () => null;
    click();
    await waitFor(() => expect(screen.queryByRole("toolbar", { name: "ハイライト" })).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    click();
    await waitFor(() => expect(screen.queryByRole("button", { name: "目次を閉じる" })).toBeNull());
  });

  it("offers no colors for selections it cannot place", async () => {
    let finishOpening!: () => void;
    foliate.createFoliateView.mockImplementationOnce(async () => {
      const view = new FakeView();
      view.open.mockReturnValue(
        new Promise<void>((resolve) => {
          finishOpening = resolve;
        }),
      );
      foliate.views.push(view);
      return { view, drawHighlight: vi.fn() };
    });
    await render(<TestEpubReader book={makeBook()} onPageChange={vi.fn()} />);
    await waitFor(() => expect(foliate.views).toHaveLength(1));
    const view = foliate.views[0] as FakeView;
    const doc = view.loadSection();
    selectInFrame(doc);
    const mouseUp = () =>
      act(() => {
        doc.dispatchEvent(new MouseEvent("mouseup"));
      });

    mouseUp();
    await act(async () => finishOpening());
    await waitFor(() => expect(view.init).toHaveBeenCalled());
    view.relocate(0, 0.1);

    doc.getSelection = () => ({ isCollapsed: true }) as Selection;
    mouseUp();
    const blank = selectInFrame(doc);
    blank.toString = () => "   ";
    mouseUp();
    selectInFrame(doc);
    view.getCFI.mockImplementation(() => {
      throw new Error("not in the book");
    });
    mouseUp();

    expect(screen.queryByRole("toolbar", { name: "選択した文章をハイライト" })).toBeNull();
  });

  it("ignores a click on a highlight it does not know, and a selection that collapses", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const doc = view.loadSection();
    selectInFrame(doc);
    act(() => {
      doc.dispatchEvent(new MouseEvent("mouseup"));
    });
    expect(await screen.findByRole("toolbar", { name: "選択した文章をハイライト" })).toBeTruthy();

    act(() => {
      view.dispatchEvent(
        new CustomEvent("show-annotation", {
          detail: { value: "epubcfi(/6/2!/4/99)", index: 0, range: selectInFrame(doc) },
        }),
      );
    });
    expect(screen.queryByRole("toolbar", { name: "ハイライト" })).toBeNull();

    doc.getSelection = () => null;
    act(() => {
      doc.dispatchEvent(new Event("selectionchange"));
    });
    expect(screen.queryByRole("toolbar", { name: "選択した文章をハイライト" })).toBeNull();
  });

  it("keeps the selection when the highlight cannot be saved", async () => {
    backend.addHighlight.mockRejectedValue(new Error("not saved"));
    const { view } = await openReader();
    view.relocate(0, 0.1);
    const doc = view.loadSection();
    selectInFrame(doc);
    act(() => {
      doc.dispatchEvent(new MouseEvent("mouseup"));
    });

    fireEvent.click(await screen.findByRole("button", { name: "黄色でハイライト" }));

    expect(await screen.findByText("not saved")).toBeTruthy();
    expect(screen.getByRole("toolbar", { name: "選択した文章をハイライト" })).toBeTruthy();
  });

  it("lands on the section when the match cannot be found in it", async () => {
    backend.searchBook.mockResolvedValue([
      { pageNumber: 2, location: "spine:1", headingPath: "", excerpt: "a channel", matchCount: 1 },
    ]);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { view } = await openReader();
    view.relocate(0, 0.1);
    fireEvent.click(screen.getByRole("button", { name: "本の中を検索" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "channel" } });
    fireEvent.submit(screen.getByRole("search"));
    const result = await screen.findByRole("button", { name: "セクション 2へ移動" });

    view.search.mockImplementationOnce(async function* () {
      yield { progress: 0.5 } as never;
      yield "done" as const;
    });
    fireEvent.click(result);
    await waitFor(() => expect(view.goTo).toHaveBeenLastCalledWith(1));

    view.search.mockImplementationOnce(async function* () {
      yield* [];
      throw new Error("search failed");
    });
    fireEvent.click(result);
    await waitFor(() => expect(warn).toHaveBeenCalled());
    await waitFor(() => expect(view.goTo).toHaveBeenCalledTimes(2));
    expect(view.goTo).toHaveBeenLastCalledWith(1);
  });

  it("shows only the percentage outside a named section", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.25, "");

    expect(screen.getByText("25%", { selector: ".reader-status" })).toBeTruthy();
  });

  it("makes the text smaller and back to the standard size", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));

    fireEvent.click(screen.getByRole("button", { name: "文字を小さく" }));
    expect(backend.saveReaderSettings).toHaveBeenLastCalledWith({
      epubFontScale: 90,
      epubFont: "original",
      epubLineHeight: "normal",
      epubMargin: "normal",
    });
    fireEvent.click(
      // The text size's reset comes first; the line spacing and margins share its label.
      screen.getAllByRole("button", { name: "標準" })[0] as HTMLElement,
    );
    expect(backend.saveReaderSettings).toHaveBeenLastCalledWith({
      epubFontScale: 100,
      epubFont: "original",
      epubLineHeight: "normal",
      epubMargin: "normal",
    });
  });

  it.each([
    ["bookmarks", "listBookmarks"],
    ["highlights", "listHighlights"],
  ] as const)("shows why the %s could not be loaded", async (_, call) => {
    backend[call].mockRejectedValue(new Error(`${call} failed`));
    await openReader();

    expect((await screen.findByRole("alert")).textContent).toBe(`${call} failed`);
  });

  it("lists a book without contents, and contents without names", async () => {
    const { view } = await openReader();
    view.relocate(0, 0.1);
    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    fireEvent.click(screen.getByRole("button", { name: "パネルを閉じる" }));
    expect(screen.queryByRole("button", { name: "Chapter One" })).toBeNull();

    foliate.views.length = 0;
    foliate.createFoliateView.mockImplementationOnce(async () => {
      const unnamed = new FakeView();
      unnamed.book.toc = [{ href: "c1.xhtml" } as never];
      foliate.views.push(unnamed);
      return { view: unnamed, drawHighlight: vi.fn() };
    });
    const second = await render(
      <TestEpubReader book={makeBook({ id: "epub-2" })} onPageChange={vi.fn()} />,
    );
    await waitFor(() => expect(foliate.views).toHaveLength(1));
    (foliate.views[0] as FakeView).relocate(0, 0.1);
    fireEvent.click(second.getAllByRole("button", { name: "目次を開く" }).at(-1)!);
    expect(second.getByRole("button", { name: "(無題)" })).toBeTruthy();
  });

  it("says when the book has no table of contents", async () => {
    foliate.createFoliateView.mockImplementationOnce(async () => {
      const view = new FakeView();
      view.book.toc = [];
      foliate.views.push(view);
      return { view, drawHighlight: vi.fn() };
    });
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));

    expect(screen.getByText("目次データが見つかりませんでした。")).toBeTruthy();
  });

  it("removes a highlight from the list", async () => {
    backend.listHighlights.mockResolvedValue([highlight({ id: 5 })]);
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.click(screen.getByRole("button", { name: "ハイライトを開く" }));
    fireEvent.click(await screen.findByRole("button", { name: "Chapter Oneのハイライトを削除" }));

    await waitFor(() => expect(backend.removeHighlight).toHaveBeenCalledWith("epub-1", 5));
  });

  it("turns, seeks, and jumps from the bottom bar of a right-to-left book", async () => {
    backend.listBookmarks.mockResolvedValue([
      bookmark({ section: 1, cfi: "epubcfi(/6/2!/4/8/1:0)", progress: 0.5 }),
    ]);
    foliate.createFoliateView.mockImplementationOnce(async () => {
      const view = new FakeView();
      view.book.dir = "rtl";
      Object.assign(view, {
        getSectionFractions: () => [0, 0.5, 1],
        getProgressOf: (index: number) => ({ tocItem: index === 0 ? { label: "Opening" } : null }),
      });
      foliate.views.push(view);
      return { view, drawHighlight: vi.fn() };
    });
    const { view } = await openReader();
    view.relocate(0, 0.1);

    fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
    expect(view.goLeft).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "前のページ" }));
    expect(view.goRight).toHaveBeenCalledOnce();

    const slider = screen.getByRole("slider", { name: "読書の進み具合" });
    expect(slider.getAttribute("dir")).toBe("rtl");
    fireEvent.change(slider, { target: { value: "250" } });
    expect(view.goToFraction).toHaveBeenLastCalledWith(0.25);

    fireEvent.click(await screen.findByRole("button", { name: /のブックマークへ移動/ }));
    expect(view.goTo).toHaveBeenLastCalledWith("epubcfi(/6/2!/4/8/1:0)");

    const rail = slider.parentElement!;
    vi.spyOn(rail, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1018, 30));
    fireEvent.pointerMove(slider, { clientX: 809 });
    expect(screen.getByText("Opening")).toBeTruthy();
    fireEvent.pointerMove(slider, { clientX: 209 });
    expect(screen.queryByText("Opening")).toBeNull();
    fireEvent.pointerDown(slider, { clientX: 209, clientY: 0 });
    fireEvent.pointerUp(slider, { clientX: 209, clientY: 0 });
    expect(view.goToFraction).toHaveBeenLastCalledWith(0.8);
  });
});

function bookmark(overrides: Partial<Omit<EpubBookmarkLocation, "kind">>): EpubBookmark {
  return {
    location: {
      kind: "epub",
      section: 1,
      cfi: "epubcfi(/6/2!/4/2/1:0)",
      progress: 0,
      ...overrides,
    },
    createdAt: "2026-11-26T00:00:00Z",
  };
}

type FakeUtterance = { text: string; lang: string; finish: () => void };

function stubSpeech() {
  const spoken: FakeUtterance[] = [];
  const cancel = vi.fn();
  vi.stubGlobal("speechSynthesis", {
    speak: (utterance: FakeUtterance) => spoken.push(utterance),
    cancel,
    getVoices: () => [],
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      lang = "";
      voice: unknown = null;
      listeners = new Map<string, () => void>();
      constructor(readonly text: string) {}
      addEventListener(type: string, listener: () => void) {
        this.listeners.set(type, listener);
      }
      finish() {
        this.listeners.get("end")?.();
      }
    },
  );
  return { spoken, cancel };
}

function highlight({
  id = 1,
  section = 1,
  color = "yellow",
  cfi = "epubcfi(/6/2!/4/2,/1:0,/1:5)",
}: {
  id?: number;
  section?: number;
  color?: HighlightColor;
  cfi?: string;
}): EpubHighlight {
  return {
    id,
    color,
    text: "first",
    note: "",
    location: { kind: "epub", section, cfi },
    createdAt: "2026-11-25T00:00:00Z",
  };
}

function selectInFrame(doc: Document): Range {
  const frame = document.createElement("iframe");
  Object.defineProperty(doc, "defaultView", { configurable: true, value: { frameElement: frame } });
  const range = doc.createRange();
  range.selectNodeContents(doc.querySelector("#text") as Node);
  range.getBoundingClientRect = () => new DOMRect(40, 200, 80, 20);
  const selection = {
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => range,
    toString: () => "Text",
    removeAllRanges: vi.fn(),
  };
  doc.getSelection = () => selection as unknown as Selection;
  return range;
}
