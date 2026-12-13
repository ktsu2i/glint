import { act, fireEvent, render as renderBase, screen, waitFor } from "@testing-library/react";
import { Suspense, useState, type ComponentProps, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const loader = vi.hoisted(() => ({
  createPdfLoadingTask: vi.fn(),
  createPdfTextLayer: vi.fn(),
  extractPdfPage: vi.fn(),
  loadPdfOutline: vi.fn(),
}));
const backend = vi.hoisted(() => ({
  addBookmark: vi.fn(),
  addHighlight: vi.fn(),
  changeHighlightColor: vi.fn(),
  changeHighlightNote: vi.fn(),
  listBookmarks: vi.fn(),
  listHighlights: vi.fn(),
  openLink: vi.fn(),
  removeBookmark: vi.fn(),
  removeHighlight: vi.fn(),
  saveBindingDirection: vi.fn(),
  saveBookSegments: vi.fn(),
  savePageLayout: vi.fn(),
  searchBook: vi.fn(),
  setWindowControlsVisible: vi.fn(),
}));

vi.mock("../../../shared/pdf/loadPdf", () => ({
  createPdfLoadingTask: loader.createPdfLoadingTask,
  createPdfTextLayer: loader.createPdfTextLayer,
  extractPdfPage: loader.extractPdfPage,
  loadPdfOutline: loader.loadPdfOutline,
}));
const pdfLinks = vi.hoisted(() => ({ byPage: new Map<number, PdfLink[]>() }));
vi.mock("./usePdfLinks", () => ({ usePdfLinks: () => pdfLinks.byPage }));
vi.mock("../api", () => ({
  addBookmark: backend.addBookmark,
  addHighlight: backend.addHighlight,
  changeHighlightColor: backend.changeHighlightColor,
  changeHighlightNote: backend.changeHighlightNote,
  listBookmarks: backend.listBookmarks,
  listHighlights: backend.listHighlights,
  openLink: backend.openLink,
  removeBookmark: backend.removeBookmark,
  removeHighlight: backend.removeHighlight,
  saveBindingDirection: backend.saveBindingDirection,
  saveBookSegments: backend.saveBookSegments,
  savePageLayout: backend.savePageLayout,
  searchBook: backend.searchBook,
  setWindowControlsVisible: backend.setWindowControlsVisible,
}));
const settings = vi.hoisted(() => ({
  getPageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
}));
vi.mock("../../../shared/api/settings", () => settings);
vi.mock("../../../shared/components/ToolButton", () => ({
  ToolButton: ({
    label,
    className = "",
    disabled = false,
    expanded,
    onClick,
    children,
  }: {
    label: string;
    className?: string;
    disabled?: boolean;
    expanded?: boolean;
    onClick?: () => void;
    children: React.ReactNode;
  }) => (
    <button
      aria-label={label}
      aria-expanded={expanded}
      className={className}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  ),
}));

import { loadReaderPreferences } from "../common/readerPreferences";
import { PdfReader } from "./PdfReader";
import type { PdfLink } from "./usePdfLinks";
import { closeDelayMilliseconds, openDelayMilliseconds } from "./useLinkHover";
import { I18nProvider } from "../../../shared/i18n/i18n";

// Opens the reader the way the app does: its settings start loading with the book.
function TestPdfReader(props: Omit<ComponentProps<typeof PdfReader>, "preferences">) {
  const [preferences] = useState(loadReaderPreferences);
  return (
    <Suspense fallback={null}>
      <PdfReader {...props} preferences={preferences} />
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
import type { BookFile } from "../../../shared/api/books";
import { shortcutHintsStore, shortcutsStore } from "../../../shared/api/settingStores";

type ResizeCallback = (entries: Array<{ contentRect: { width: number; height: number } }>) => void;

const resize = {
  callbacks: [] as ResizeCallback[],
  observe: vi.fn(),
  disconnect: vi.fn(),
};

class FakeResizeObserver {
  constructor(callback: ResizeCallback) {
    resize.callbacks.push(callback);
  }

  observe = resize.observe;
  disconnect = resize.disconnect;
}

function makePage(overrides: Record<string, unknown> = {}) {
  const renderTask = {
    promise: Promise.resolve(),
    cancel: vi.fn(),
  };
  return {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 200 * scale,
      height: 100 * scale,
    })),
    render: vi.fn(() => renderTask),
    getTextContent: vi.fn(async () => ({
      items: [
        { str: "Alpha", hasEOL: true },
        { str: "Beta", hasEOL: false },
        { type: "marked-content" },
      ],
    })),
    renderTask,
    ...overrides,
  };
}

function makeDocument(page = makePage()) {
  return {
    numPages: 2,
    getPage: vi.fn(async (_pageNumber: number) => page),
  };
}

function makeBook(url = "/book/1", indexedPageCount = 2): BookFile {
  return {
    id: "book-1",
    title: "Guide",
    name: "Guide.pdf",
    url,
    size: 10,
    initialPage: 1,
    indexedPageCount,
    nextSegment: indexedPageCount + 1,
    coverStatus: "pending",
  };
}

function resolveDocument(document = makeDocument()) {
  const task = { promise: Promise.resolve(document), destroy: vi.fn(async () => {}) };
  loader.createPdfLoadingTask.mockResolvedValue(task);
  return { task, document };
}

afterEach(() => {
  vi.useRealTimers();
  shortcutHintsStore.set(true);
});

beforeEach(() => {
  vi.clearAllMocks();
  pdfLinks.byPage = new Map();
  resize.callbacks = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 1 });
  loader.createPdfTextLayer.mockImplementation(async () => ({
    render: vi.fn(async () => {}),
    cancel: vi.fn(),
  }));
  loader.extractPdfPage.mockImplementation(
    async (document: ReturnType<typeof makeDocument>, pageNumber: number) => {
      const page = await document.getPage(pageNumber);
      const textContent = await page.getTextContent();
      const viewport = page.getViewport({ scale: 1 });
      return {
        pageNumber,
        text: textContent.items
          .filter((item: { str?: string }) => "str" in item)
          .map(
            (item: { str?: string; hasEOL?: boolean }) =>
              `${item.str ?? ""}${item.hasEOL === true ? "\n" : " "}`,
          )
          .join("")
          .trim(),
        width: viewport.width,
        height: viewport.height,
      };
    },
  );
  loader.loadPdfOutline.mockResolvedValue([]);
  backend.saveBookSegments.mockImplementation(
    async (_bookId: string, pages: Array<{ pageNumber: number }>) => pages.at(-1)?.pageNumber ?? 0,
  );
  backend.searchBook.mockResolvedValue([]);
  backend.listBookmarks.mockResolvedValue([]);
  backend.addBookmark.mockImplementation(async (_bookId: string, location: unknown) => ({
    location,
    createdAt: "2026-06-23T00:00:00Z",
  }));
  backend.removeBookmark.mockResolvedValue(undefined);
  backend.listHighlights.mockResolvedValue([]);
  backend.addHighlight.mockImplementation(
    async (_bookId: string, input: { pageCount: number } & Record<string, unknown>) => {
      const { pageCount: _pageCount, ...rest } = input;
      return { ...rest, id: 41, createdAt: "2026-11-25T00:00:00Z" };
    },
  );
  backend.removeHighlight.mockResolvedValue(undefined);
  backend.changeHighlightColor.mockImplementation(
    async (_bookId: string, _id: number, color: string) => color,
  );
  backend.changeHighlightNote.mockImplementation(
    async (_bookId: string, _id: number, note: string) => note.trim(),
  );
  backend.setWindowControlsVisible.mockResolvedValue(undefined);
  backend.saveBindingDirection.mockResolvedValue(undefined);
  backend.savePageLayout.mockResolvedValue(undefined);
  settings.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "single" });
  settings.getReaderBarsSettings.mockResolvedValue({ showOnOpen: true });
});

async function openWithPageLink() {
  pdfLinks.byPage = new Map([
    [
      1,
      [
        {
          kind: "page",
          page: 3,
          left: null,
          top: 0.5,
          x: 0.1,
          y: 0.2,
          width: 0.05,
          height: 0.02,
        },
      ],
    ],
  ]);
  const pdfDocument = makeDocument();
  pdfDocument.numPages = 4;
  resolveDocument(pdfDocument);
  await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
  act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
  await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));
  const link = await screen.findByRole("link", { name: "3ページへ移動" });
  // The hover delays below run on fake timers, so the tests do not wait for them.
  vi.useFakeTimers();
  return { pdfDocument, link };
}

async function advance(milliseconds: number) {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
}

async function hover(link: HTMLElement) {
  fireEvent.pointerEnter(link);
  await advance(openDelayMilliseconds);
  return screen.getByRole("dialog");
}

/** The title of the open reader sheet, if any. */
function openSheetTitle() {
  return globalThis.document.querySelector(".reader-sheet")?.getAttribute("aria-label");
}

describe("PdfReader", () => {
  it("loads, renders, navigates, and adjusts zoom", async () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 2 });
    const page = makePage();
    const { task, document } = resolveDocument(makeDocument(page));
    const onPageChange = vi.fn();
    const { unmount } = await render(
      <TestPdfReader book={makeBook()} onPageChange={onPageChange} />,
    );

    await waitFor(() =>
      expect(loader.createPdfLoadingTask).toHaveBeenCalledWith("/book/1", expect.any(AbortSignal)),
    );

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(onPageChange).toHaveBeenCalledWith(1, 2));
    expect(page.render).toHaveBeenCalledWith(
      expect.objectContaining({
        transform: [2, 0, 0, 2, 0, 0],
      }),
    );
    expect(screen.getByText("200%")).toBeTruthy();

    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 1000, height: 300 } }]));
    await screen.findByText("300%");
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 20, height: 300 } }]));
    await screen.findByText("10%");

    fireEvent.click(screen.getByRole("button", { name: "拡大" }));
    await screen.findByText("40%");
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    fireEvent.click(screen.getByRole("button", { name: "縮小" }));
    await screen.findByText("40%");
    fireEvent.click(screen.getByRole("button", { name: "全体を表示" }));
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "幅に合わせる" }));
    expect(screen.getByRole("button", { name: "幅に合わせる" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    fireEvent.click(screen.getByRole("button", { name: "全体を表示" }));

    fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
    await waitFor(() => expect(document.getPage).toHaveBeenCalledWith(2));
    expect(screen.getByRole("button", { name: "次のページ" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "前のページ" }));
    await waitFor(() => expect(document.getPage).toHaveBeenLastCalledWith(1));

    unmount();
    expect(page.renderTask.cancel).toHaveBeenCalled();
    expect(task.destroy).toHaveBeenCalled();
  });

  it("reads the extracted page text aloud", async () => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", {
      speak,
      cancel: vi.fn(),
      getVoices: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        voice: unknown = null;
        constructor(readonly text: string) {}
        addEventListener() {}
      },
    );
    resolveDocument(makeDocument());
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);

    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    const button = screen.getByRole("button", { name: "読み上げを開始" });
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    fireEvent.click(button);

    await waitFor(() => expect(speak).toHaveBeenCalled());
    expect(speak.mock.calls[0]?.[0]).toMatchObject({ text: "Alpha\nBeta" });
  });

  it("jumps to a page typed in the toolbar input and clamps invalid values", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 12;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    let input = screen.getByLabelText<HTMLInputElement>("ページ番号");
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(7));
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("7 ");

    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    input = screen.getByLabelText<HTMLInputElement>("ページ番号");
    fireEvent.change(input, { target: { value: "999" } });
    fireEvent.blur(input);
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(12));
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("12 ");

    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    input = screen.getByLabelText<HTMLInputElement>("ページ番号");
    fireEvent.change(input, { target: { value: "abc" } });
    fireEvent.blur(input);
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(12);
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("12 ");

    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    input = screen.getByLabelText<HTMLInputElement>("ページ番号");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("12 ");
  });

  it("jumps with the bottom page slider and resets the reader scroll position", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 12;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    const stage = globalThis.document.querySelector(".pdf-stage") as HTMLDivElement;
    stage.scrollTop = 180;
    stage.scrollLeft = 90;
    const slider = screen.getByRole<HTMLInputElement>("slider", { name: "ページスライダー" });
    expect(slider.min).toBe("1");
    expect(slider.max).toBe("12");
    expect(slider.value).toBe("1");
    expect(slider.getAttribute("aria-valuetext")).toBe("12ページ中1ページ");

    fireEvent.change(slider, { target: { value: "8" } });

    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(8));
    expect(slider.value).toBe("8");
    expect(slider.getAttribute("aria-valuetext")).toBe("12ページ中8ページ");
    expect(stage.scrollTop).toBe(0);
    expect(stage.scrollLeft).toBe(0);
  });

  it("goes back to where a jump started and forward again", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 12;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));
    const slider = screen.getByRole<HTMLInputElement>("slider", { name: "ページスライダー" });

    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    const input = screen.getByLabelText<HTMLInputElement>("ページ番号");
    fireEvent.change(input, { target: { value: "1" } });
    fireEvent.submit(input);
    fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
    expect(screen.queryByRole("button", { name: /に戻る/ })).toBeNull();

    fireEvent.change(slider, { target: { value: "5" } });
    fireEvent.change(slider, { target: { value: "8" } });
    expect(slider.value).toBe("8");

    fireEvent.click(screen.getByRole("button", { name: "2ページに戻る" }));
    expect(slider.value).toBe("2");
    expect(screen.queryByRole("button", { name: /に戻る/ })).toBeNull();

    fireEvent.keyDown(window, { key: "]", metaKey: true });
    expect(slider.value).toBe("8");
    fireEvent.keyDown(window, { key: "[", metaKey: true });
    expect(slider.value).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "8ページに進む" }));
    expect(slider.value).toBe("8");

    vi.spyOn(slider.parentElement!, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 218, 30),
    );
    fireEvent.pointerDown(slider, { clientX: 209, clientY: 10 });
    fireEvent.pointerUp(slider, { clientX: 209, clientY: 10 });
    expect(slider.value).toBe("12");
    expect(screen.getByRole("button", { name: "8ページに戻る" })).toBeTruthy();
  });

  it("shows bookmarks on the page slider and jumps from their markers", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 12;
    backend.listBookmarks.mockResolvedValue([
      { location: { kind: "pdf", page: 4 }, createdAt: "2026-06-23T00:00:00Z" },
      { location: { kind: "pdf", page: 10 }, createdAt: "2026-06-23T00:01:00Z" },
    ]);
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));

    const pageFourMarker = await screen.findByRole("button", {
      name: "ブックマーク付きの4ページへ移動",
    });
    expect(pageFourMarker.parentElement?.className).toBe("reader-slider-bookmarks");
    expect(pageFourMarker.getAttribute("style")).toContain("27.2727");
    expect(pageFourMarker.querySelector("svg")).toBeNull();
    expect(pageFourMarker.querySelector(".reader-slider-bookmark-dot")).toBeTruthy();
    expect(screen.getByRole("button", { name: "ブックマーク付きの10ページへ移動" })).toBeTruthy();

    fireEvent.click(pageFourMarker);

    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(4));
    expect(pageFourMarker.getAttribute("aria-current")).toBe("page");
  });

  it("hides bookmarks beyond the last page of a revised document", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 12;
    backend.listBookmarks.mockResolvedValue([
      { location: { kind: "pdf", page: 4 }, createdAt: "2026-06-23T00:00:00Z" },
      { location: { kind: "pdf", page: 30 }, createdAt: "2026-06-23T00:01:00Z" },
    ]);
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));

    expect(
      await screen.findByRole("button", { name: "ブックマーク付きの4ページへ移動" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "ブックマーク付きの30ページへ移動" })).toBeNull();
  });

  it("resets the reader scroll position after button, page input, and TOC navigation", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 12;
    resolveDocument(pdfDocument);
    loader.loadPdfOutline.mockResolvedValue([{ title: "第2章", pageNumber: 9, children: [] }]);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    const stage = globalThis.document.querySelector(".pdf-stage") as HTMLDivElement;
    stage.scrollTop = 180;
    stage.scrollLeft = 90;
    fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));
    expect(stage.scrollTop).toBe(0);
    expect(stage.scrollLeft).toBe(0);

    stage.scrollTop = 180;
    stage.scrollLeft = 90;
    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    const input = screen.getByLabelText<HTMLInputElement>("ページ番号");
    fireEvent.change(input, { target: { value: "7" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(7));
    expect(stage.scrollTop).toBe(0);
    expect(stage.scrollLeft).toBe(0);

    stage.scrollTop = 180;
    stage.scrollLeft = 90;
    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    fireEvent.click(await screen.findByRole("button", { name: /第2章/ }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(9));
    expect(stage.scrollTop).toBe(0);
    expect(stage.scrollLeft).toBe(0);
  });

  it("turns pages with arrow keys and ignores them inside editable elements", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.keyDown(globalThis.window, { key: "ArrowRight" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2));

    fireEvent.keyDown(globalThis.window, { key: "ArrowRight" });
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2);

    fireEvent.keyDown(globalThis.window, { key: "ArrowLeft" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1));

    fireEvent.keyDown(globalThis.window, { key: "ArrowLeft" });
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1);

    const input = globalThis.document.createElement("input");
    globalThis.document.body.append(input);
    input.focus();
    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1);
    input.remove();

    fireEvent.keyDown(globalThis.window, { key: "ArrowRight", metaKey: true });
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1);
  });

  it("turns a right-to-left book forward to the left, and with Page Up and Page Down", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    await render(
      <TestPdfReader book={{ ...makeBook(), bindingDirection: "rtl" }} onPageChange={vi.fn()} />,
    );
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.keyDown(globalThis.window, { key: "ArrowLeft" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2));
    fireEvent.keyDown(globalThis.window, { key: "ArrowRight" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1));
    fireEvent.keyDown(globalThis.window, { key: "PageDown" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2));
    fireEvent.keyDown(globalThis.window, { key: "PageUp" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1));
  });

  it("uses the keys chosen in the settings", async () => {
    shortcutsStore.set({ "reader.nextPage": "Space", "reader.fitWidth": "" });
    const { pdfDocument } = await renderLoaded();

    fireEvent.keyDown(globalThis.window, { key: "PageDown" });
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1);
    fireEvent.keyDown(globalThis.window, { key: " " });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2));

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    expect(fireEvent.keyDown(window, { key: "2", metaKey: true })).toBe(true);
    const fitWidth = screen.getByRole("button", { name: "幅に合わせる" });
    expect(fitWidth.getAttribute("aria-keyshortcuts")).toBeNull();
    expect(fitWidth.querySelector("kbd")).toBeNull();
  });

  it("hides the keys on the fit buttons when the settings turn hints off", async () => {
    shortcutHintsStore.set(false);
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    const fitPage = screen.getByRole("button", { name: "全体を表示" });
    expect(fitPage.getAttribute("aria-keyshortcuts")).toBe("Meta+0");
    expect(fitPage.querySelector("kbd")).toBeNull();
    expect(screen.getByRole("button", { name: "幅に合わせる" }).querySelector("kbd")).toBeNull();
  });

  it("ignores page keys while the PDF is still loading", async () => {
    loader.createPdfLoadingTask.mockResolvedValue({
      promise: new Promise(() => {}),
      destroy: vi.fn(async () => {}),
    });
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    await waitFor(() => expect(loader.createPdfLoadingTask).toHaveBeenCalled());

    expect(fireEvent.keyDown(globalThis.window, { key: "ArrowRight" })).toBe(true);
  });

  it("zooms manually on a ctrl+wheel pinch gesture and ignores plain scrolls", async () => {
    const page = makePage();
    resolveDocument(makeDocument(page));
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await screen.findByText("200%");

    const stage = globalThis.document.querySelector(".pdf-stage") as HTMLDivElement;
    const plainEvent = new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true });
    act(() => {
      stage.dispatchEvent(plainEvent);
    });
    expect(plainEvent.defaultPrevented).toBe(false);
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "true",
    );

    const pinchEvent = new WheelEvent("wheel", {
      deltaY: -20,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      stage.dispatchEvent(pinchEvent);
    });
    expect(pinchEvent.defaultPrevented).toBe(true);
    await screen.findByText("244%");
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "false",
    );

    const zoomOutEvent = new WheelEvent("wheel", {
      deltaY: 400,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      stage.dispatchEvent(zoomOutEvent);
    });
    await screen.findByText("40%");
  });

  it("fits the whole page when height is the limiting dimension", async () => {
    const page = makePage({
      getViewport: vi.fn(({ scale }: { scale: number }) => ({
        width: 200 * scale,
        height: 400 * scale,
      })),
    });
    resolveDocument(makeDocument(page));
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));

    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));

    await screen.findByText("75%");
    expect(page.getViewport).toHaveBeenLastCalledWith({ scale: 0.75 });
    const canvas = globalThis.document.querySelector(".pdf-canvas") as HTMLCanvasElement;
    expect(canvas.style.width).toBe("150px");
    expect(canvas.style.height).toBe("300px");
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("restores and clamps the saved reading position", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} initialPage={9} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));

    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("2 / 2");
  });

  it.each([
    [
      Object.assign(new Error("Invalid PDF structure."), { name: "InvalidPDFException" }),
      "このPDFは壊れているため開けません。",
    ],
    [new Error("broken PDF"), "PDFを開けませんでした。"],
    ["unknown", "PDFを開けませんでした。"],
  ])("reports document loading failures", async (reason, message) => {
    loader.createPdfLoadingTask.mockRejectedValue(reason);
    await render(<TestPdfReader book={makeBook("/book/broken")} onPageChange={vi.fn()} />);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", message);
    expect(globalThis.document.querySelector(".pdf-spread")?.classList).toContain("is-failed");
  });

  it("reports a load timeout and destroys an initialized loading task", async () => {
    vi.useFakeTimers();
    const task = { promise: new Promise(() => {}), destroy: vi.fn(async () => {}) };
    loader.createPdfLoadingTask.mockResolvedValue(task);
    await render(<TestPdfReader book={makeBook("/book/slow")} onPageChange={vi.fn()} />);
    await act(async () => {});

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByRole("alert").textContent).toContain("タイムアウト");
    expect(task.destroy).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("renders at unit device scale", async () => {
    Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 0 });
    const page = makePage();
    resolveDocument(makeDocument(page));
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 200, height: 100 } }]));

    await waitFor(() =>
      expect(page.render).toHaveBeenCalledWith(
        expect.objectContaining({
          transform: undefined,
        }),
      ),
    );
  });

  it("falls back to unit scale when the viewport ratio is zero", async () => {
    const page = makePage({
      getViewport: vi
        .fn()
        .mockReturnValueOnce({ width: Number.POSITIVE_INFINITY, height: 100 })
        .mockReturnValueOnce({ width: 200, height: 100 }),
    });
    resolveDocument(makeDocument(page));
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 200, height: 100 } }]));

    await waitFor(() =>
      expect(page.render).toHaveBeenCalledWith(
        expect.objectContaining({
          viewport: { width: 200, height: 100 },
        }),
      ),
    );
  });

  it("reports canvas and non-Error rendering failures", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    resolveDocument();
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Canvasを初期化できませんでした。",
    );
  });

  it("uses the generic rendering error for non-Error rejections", async () => {
    resolveDocument({
      numPages: 2,
      getPage: vi.fn(async () => {
        // oxlint-disable-next-line eslint/no-throw-literal, typescript/only-throw-error -- tests a non-Error rejection.
        throw "bad render";
      }),
    });
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "ページを描画できませんでした。",
    );
  });

  it("ignores PDF.js render cancellation errors", async () => {
    const cancellation = new Error("cancelled");
    cancellation.name = "RenderingCancelledException";
    resolveDocument({
      numPages: 1,
      getPage: vi.fn(async () => {
        throw cancellation;
      }),
    });
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await act(async () => {});

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("stops rendering work after unmount", async () => {
    let resolvePage!: (page: ReturnType<typeof makePage>) => void;
    const document = {
      numPages: 1,
      getPage: vi.fn(
        () =>
          new Promise<ReturnType<typeof makePage>>((resolve) => {
            resolvePage = resolve;
          }),
      ),
    };
    resolveDocument(document);
    const { unmount } = await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(document.getPage).toHaveBeenCalled());
    unmount();
    resolvePage(makePage());
    await act(async () => {});
  });

  it("renders two pages side by side in spread mode", async () => {
    const pageOne = makePage({
      getTextContent: vi.fn(async () => ({
        items: [{ str: "First", hasEOL: false }],
      })),
    });
    const pageTwo = makePage({
      getTextContent: vi.fn(async () => ({
        items: [{ str: "Second", hasEOL: false }],
      })),
    });
    const pdfDocument = {
      numPages: 4,
      getPage: vi.fn(async (...args: unknown[]) => (args[0] === 1 ? pageOne : pageTwo)),
    };
    resolveDocument(pdfDocument);
    const onPageChange = vi.fn();
    await render(<TestPdfReader book={makeBook()} onPageChange={onPageChange} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));

    const canvases = globalThis.document.querySelectorAll(".pdf-canvas");
    expect(canvases.length).toBe(2);
    expect(canvases[0]!.getAttribute("aria-label")).toBe("1ページ");
    expect(canvases[1]!.getAttribute("aria-label")).toBe("2ページ");
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("1–2");
    await waitFor(() => expect(onPageChange).toHaveBeenCalledWith(1, 4));
  });

  it("commits both spread pages together after rendering them in parallel during zoom", async () => {
    const pageOne = makePage();
    const pageTwo = makePage();
    const pdfDocument = {
      numPages: 4,
      getPage: vi.fn(async (number: number) => (number === 1 ? pageOne : pageTwo)),
    };
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    await waitFor(() => expect(pageOne.render).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    await waitFor(() => expect(pageTwo.render).toHaveBeenCalledTimes(1));
    await screen.findByText("200%");

    let resolveLeft!: () => void;
    let resolveRight!: () => void;
    pageOne.render.mockImplementationOnce(() => ({
      promise: new Promise<void>((resolve) => {
        resolveLeft = resolve;
      }),
      cancel: vi.fn(),
    }));
    pageTwo.render.mockImplementationOnce(() => ({
      promise: new Promise<void>((resolve) => {
        resolveRight = resolve;
      }),
      cancel: vi.fn(),
    }));

    const [leftCanvas, rightCanvas] = Array.from(
      globalThis.document.querySelectorAll<HTMLCanvasElement>(".pdf-canvas"),
    );
    expect(leftCanvas!.style.width).toBe("400px");
    expect(rightCanvas!.style.width).toBe("400px");

    fireEvent.click(screen.getByRole("button", { name: "拡大" }));
    await waitFor(() => expect(pageOne.render).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(pageTwo.render).toHaveBeenCalledTimes(2));
    expect(leftCanvas!.style.width).toBe("400px");
    expect(rightCanvas!.style.width).toBe("400px");

    await act(async () => resolveLeft());
    expect(leftCanvas!.style.width).toBe("400px");
    expect(rightCanvas!.style.width).toBe("400px");

    await act(async () => resolveRight());
    await waitFor(() => expect(leftCanvas!.style.width).toBe("420px"));
    expect(rightCanvas!.style.width).toBe("420px");
  });

  it("advances by two pages with the next button and arrow keys in spread mode", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 6;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));

    fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(3));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(4));

    fireEvent.keyDown(globalThis.window, { key: "ArrowRight" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(5));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(6));

    expect(screen.getByRole("button", { name: "次のページ" })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: "前のページ" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(4));
  });

  it("renders a single canvas in spread mode when on the last page", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 1;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "両開き" }));

    const canvases = globalThis.document.querySelectorAll(".pdf-canvas");
    expect(canvases.length).toBe(1);
    expect(globalThis.document.querySelector(".page-count")?.textContent).toContain("1 / 1");
  });

  it("toggles back from spread to single page view", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 4;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    await waitFor(() => expect(globalThis.document.querySelectorAll(".pdf-canvas").length).toBe(2));

    fireEvent.click(screen.getByRole("button", { name: "片開き" }));
    await waitFor(() => expect(globalThis.document.querySelectorAll(".pdf-canvas").length).toBe(1));
    expect(backend.savePageLayout.mock.calls).toEqual([
      ["book-1", "spread"],
      ["book-1", "single"],
    ]);
  });

  it("opens in the default layout from the settings when the book has none", async () => {
    settings.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "spread" });
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 4;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));

    await waitFor(() => expect(globalThis.document.querySelectorAll(".pdf-canvas").length).toBe(2));
    expect(backend.savePageLayout).not.toHaveBeenCalled();
  });

  it("opens in the layout saved for the book over the default", async () => {
    settings.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "single" });
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 4;
    resolveDocument(pdfDocument);
    await render(
      <TestPdfReader book={{ ...makeBook(), pageLayout: "spread" }} onPageChange={vi.fn()} />,
    );
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));

    await waitFor(() => expect(globalThis.document.querySelectorAll(".pdf-canvas").length).toBe(2));
  });

  it("renders the text layer over each rendered page and cancels on unmount", async () => {
    const pageOne = makePage({
      getTextContent: vi.fn(async () => ({
        items: [{ str: "Left", hasEOL: false }],
      })),
    });
    const pageTwo = makePage({
      getTextContent: vi.fn(async () => ({
        items: [{ str: "Right", hasEOL: false }],
      })),
    });
    const pdfDocument = {
      numPages: 4,
      getPage: vi.fn(async (...args: unknown[]) => (args[0] === 1 ? pageOne : pageTwo)),
    };
    resolveDocument(pdfDocument);
    const textLayerOne = { render: vi.fn(async () => {}), cancel: vi.fn() };
    const textLayerTwo = { render: vi.fn(async () => {}), cancel: vi.fn() };
    loader.createPdfTextLayer
      .mockResolvedValueOnce(textLayerOne)
      .mockResolvedValueOnce(textLayerTwo);
    const { unmount } = await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    fireEvent.click(screen.getByRole("button", { name: "両開き" }));

    await waitFor(() => expect(loader.createPdfTextLayer).toHaveBeenCalledTimes(2));
    const containers = globalThis.document.querySelectorAll<HTMLElement>(".text-layer[data-page]");
    expect(containers.length).toBe(2);
    expect(containers[0]!.dataset.page).toBe("1");
    expect(containers[1]!.dataset.page).toBe("2");
    expect((containers[0] as HTMLElement).style.getPropertyValue("--total-scale-factor")).not.toBe(
      "",
    );
    expect(textLayerOne.render).toHaveBeenCalled();
    expect(textLayerTwo.render).toHaveBeenCalled();

    unmount();
    expect(textLayerOne.cancel).toHaveBeenCalled();
    expect(textLayerTwo.cancel).toHaveBeenCalled();
  });

  it("opens an empty TOC panel when the PDF has no outline", async () => {
    resolveDocument();
    loader.loadPdfOutline.mockResolvedValue([]);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(loader.loadPdfOutline).toHaveBeenCalled());

    expect(screen.queryByRole("button", { name: "目次を閉じる" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    await screen.findByText("目次データが見つかりませんでした。");
    expect(screen.getByRole("button", { name: "目次を閉じる" })).toBeTruthy();
  });

  it("opens web links on the page without toggling the reader controls", async () => {
    backend.openLink.mockResolvedValue(undefined);
    pdfLinks.byPage = new Map([
      [
        1,
        [
          {
            kind: "web",
            url: "https://example.com/docs",
            x: 0.1,
            y: 0.2,
            width: 0.3,
            height: 0.05,
          },
        ],
      ],
      [2, []],
    ]);
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 4;
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 800, height: 300 } }]));
    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));

    const link = await screen.findByRole("link", { name: "https://example.com/docs" });
    expect(link.getAttribute("href")).toBe("https://example.com/docs");
    expect(link.style.left).toBe("10%");
    expect(link.style.top).toBe("20%");
    expect(link.style.width).toBe("30%");
    expect(link.style.height).toBe("5%");
    expect(globalThis.document.querySelectorAll(".pdf-link-layer").length).toBe(1);

    const reader = screen.getByRole("region", { name: "PDFリーダー" });
    const chromeVisible = reader.className.includes("is-chrome-visible");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(backend.openLink).toHaveBeenCalledWith("https://example.com/docs");
    expect(reader.className.includes("is-chrome-visible")).toBe(chromeVisible);
  });

  it("previews a link to another page while the pointer rests on it", async () => {
    const { pdfDocument, link } = await openWithPageLink();
    expect(link.getAttribute("href")).toBe("#page=3");

    fireEvent.pointerEnter(link);
    await advance(openDelayMilliseconds - 1);
    expect(screen.queryByRole("dialog")).toBeNull();
    await advance(1);
    const preview = screen.getByRole("dialog", { name: "3ページのプレビュー" });
    await advance(60);
    expect(pdfDocument.getPage).toHaveBeenCalledWith(3);

    // Moving from the link into the preview keeps it open.
    fireEvent.pointerLeave(link);
    fireEvent.pointerEnter(preview);
    await advance(closeDelayMilliseconds);
    expect(screen.getByRole("dialog")).toBe(preview);

    fireEvent.pointerLeave(preview);
    await advance(closeDelayMilliseconds);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("goes to the page a link leads to from the link or its preview, and can come back", async () => {
    const { link } = await openWithPageLink();

    await hover(link);
    fireEvent.click(screen.getByRole("button", { name: "3ページへ移動" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    await advance(0);
    fireEvent.click(screen.getByRole("button", { name: "1ページに戻る" }));

    await advance(0);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByRole("link", { name: "3ページへ移動" }).dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    await advance(0);
    expect(screen.getByRole("button", { name: "1ページに戻る" })).toBeTruthy();
  });

  it("closes a link preview with Escape or when the pages move", async () => {
    const { link } = await openWithPageLink();

    await hover(link);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();

    await hover(link);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("hides the floating controls while reading and brings them back on demand", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 6;
    resolveDocument(pdfDocument);
    const onBack = vi.fn();
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} onBack={onBack} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    const reader = screen.getByRole("region", { name: "PDFリーダー" });
    const stage = globalThis.document.querySelector(".pdf-stage") as HTMLDivElement;
    expect(reader.className).toContain("is-chrome-visible");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(reader.className).not.toContain("is-chrome-visible"));
    expect(globalThis.document.querySelector(".reader-status")?.textContent).toBe("2 / 6");

    fireEvent.click(stage);
    expect(reader.className).toContain("is-chrome-visible");
    fireEvent.click(stage);
    expect(reader.className).not.toContain("is-chrome-visible");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(reader.className).toContain("is-chrome-visible");

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    expect(screen.getByRole("complementary", { name: "目次" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("complementary", { name: "目次" })).toBeNull();
    expect(reader.className).toContain("is-chrome-visible");

    fireEvent.click(screen.getByRole("button", { name: "ブックマークを開く" }));
    fireEvent.click(stage);
    expect(screen.queryByRole("complementary", { name: "ブックマーク" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "本の中を検索" }));
    fireEvent.click(screen.getByRole("button", { name: "パネルを閉じる" }));
    expect(screen.queryByRole("complementary", { name: "本文検索" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "本棚" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("hides the window controls with the toolbars and restores them on close", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 6;
    resolveDocument(pdfDocument);
    const { unmount } = await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));
    expect(backend.setWindowControlsVisible).toHaveBeenLastCalledWith(true);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(backend.setWindowControlsVisible).toHaveBeenLastCalledWith(false));

    const topbar = globalThis.document.querySelector(".reader-topbar") as HTMLElement;
    fireEvent.mouseEnter(topbar);
    expect(backend.setWindowControlsVisible).toHaveBeenLastCalledWith(true);
    fireEvent.mouseLeave(topbar);
    await waitFor(() => expect(backend.setWindowControlsVisible).toHaveBeenLastCalledWith(false));

    unmount();
    expect(backend.setWindowControlsVisible).toHaveBeenLastCalledWith(true);
  });

  it("persists page bookmarks, navigates from the bookmark panel, and removes them", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    backend.listBookmarks.mockResolvedValue([
      {
        location: { kind: "pdf", page: 2 },
        createdAt: "2026-06-23T00:00:00Z",
      },
    ]);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 500, height: 300 } }]));
    await waitFor(() => expect(backend.listBookmarks).toHaveBeenCalledWith("book-1", "pdf"));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "ブックマークを開く" }));
    expect(await screen.findByText("2ページ")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "ブックマークの2ページへ移動" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));

    fireEvent.click(screen.getAllByRole("button", { name: "2ページのブックマークを削除" })[0]!);
    await waitFor(() =>
      expect(backend.removeBookmark).toHaveBeenCalledWith("book-1", { kind: "pdf", page: 2 }),
    );
    expect(screen.queryByText("2ページ")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "前のページ" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1));
    fireEvent.click(screen.getByRole("button", { name: "1ページをブックマークに保存" }));
    await waitFor(() =>
      expect(backend.addBookmark).toHaveBeenCalledWith("book-1", { kind: "pdf", page: 1 }, 2),
    );
    expect(await screen.findByText("1ページ")).toBeTruthy();
  });

  it("lists highlights, draws them on their page, jumps to them, and removes them", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    backend.listHighlights.mockResolvedValue([
      {
        id: 7,
        color: "green",
        text: "依存の向きは一方向に保つ",
        location: { kind: "pdf", page: 2, rects: [{ x: 0.1, y: 0.2, width: 0.5, height: 0.03 }] },
        createdAt: "2026-11-25T00:00:00Z",
      },
    ]);
    const { container } = await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 500, height: 300 } }]));
    await waitFor(() => expect(backend.listHighlights).toHaveBeenCalledWith("book-1", "pdf"));
    await waitFor(() => expect(container.querySelector(".pdf-page[data-page='1']")).toBeTruthy());
    expect(container.querySelector(".highlight-mark")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "ハイライトを開く" }));
    expect(await screen.findByText("依存の向きは一方向に保つ")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2ページのハイライトへ移動" }));
    await waitFor(() => expect(container.querySelector(".pdf-page[data-page='2']")).toBeTruthy());
    const mark = container.querySelector<HTMLElement>(".highlight-mark.is-green");
    expect(mark?.style.left).toBe("10%");
    expect(mark?.style.width).toBe("50%");

    fireEvent.click(screen.getByRole("button", { name: "2ページのハイライトを削除" }));
    await waitFor(() => expect(backend.removeHighlight).toHaveBeenCalledWith("book-1", 7));
    expect(screen.queryByText("依存の向きは一方向に保つ")).toBeNull();
    expect(container.querySelector(".highlight-mark")).toBeNull();
    expect(
      screen.getByText("ページの文章を選択して色を選ぶと、ハイライトを引けます。"),
    ).toBeTruthy();
  });

  it("highlights a text selection in the chosen color and removes it from the page", async () => {
    resolveDocument();
    const { container } = await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 500, height: 300 } }]));
    await waitFor(() => expect(container.querySelector(".pdf-page[data-page='1']")).toBeTruthy());
    await waitFor(() => expect(loader.createPdfTextLayer).toHaveBeenCalled());

    const page = container.querySelector<HTMLElement>(".pdf-page[data-page='1']")!;
    page.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100);
    const span = globalThis.document.createElement("span");
    span.textContent = "Alpha Beta";
    page.querySelector(".text-layer")!.append(span);
    Object.defineProperty(Range.prototype, "getClientRects", {
      configurable: true,
      value: () => [new DOMRect(20, 10, 100, 10)],
    });
    Object.defineProperty(Range.prototype, "getBoundingClientRect", {
      configurable: true,
      value: () => new DOMRect(20, 10, 100, 10),
    });
    try {
      window.getSelection()!.selectAllChildren(span);
      fireEvent.mouseUp(container.querySelector(".pdf-stage")!);

      fireEvent.click(await screen.findByRole("button", { name: "黄色でハイライト" }));
      await waitFor(() =>
        expect(backend.addHighlight).toHaveBeenCalledWith("book-1", {
          location: { kind: "pdf", page: 1, rects: [{ x: 0.1, y: 0.1, width: 0.5, height: 0.1 }] },
          pageCount: 2,
          color: "yellow",
          text: "Alpha Beta",
        }),
      );
      await waitFor(() =>
        expect(container.querySelector(".highlight-mark.is-yellow")).toBeTruthy(),
      );
      expect(screen.queryByRole("toolbar", { name: "選択した文章をハイライト" })).toBeNull();
      expect(window.getSelection()?.isCollapsed).toBe(true);

      fireEvent.click(container.querySelector(".pdf-stage")!, { clientX: 60, clientY: 15 });
      const actions = await screen.findByRole("toolbar", { name: "ハイライト" });
      expect(screen.getByRole("button", { name: "黄色に変更" }).getAttribute("aria-pressed")).toBe(
        "true",
      );
      fireEvent.click(screen.getByRole("button", { name: "紫に変更" }));
      await waitFor(() =>
        expect(backend.changeHighlightColor).toHaveBeenCalledWith("book-1", 41, "purple"),
      );
      await waitFor(() =>
        expect(container.querySelector(".highlight-mark.is-purple")).toBeTruthy(),
      );
      expect(container.querySelector(".highlight-mark.is-yellow")).toBeNull();
      expect(screen.getByRole("button", { name: "紫に変更" }).getAttribute("aria-pressed")).toBe(
        "true",
      );
      expect(actions.textContent).toBe("");

      fireEvent.click(screen.getByRole("button", { name: "メモを追加" }));
      fireEvent.change(screen.getByRole("textbox", { name: "メモ" }), {
        target: { value: " 後で読み返す " },
      });
      fireEvent.keyDown(screen.getByRole("textbox", { name: "メモ" }), {
        key: "Enter",
        metaKey: true,
      });
      await waitFor(() =>
        expect(backend.changeHighlightNote).toHaveBeenCalledWith("book-1", 41, " 後で読み返す "),
      );
      await waitFor(() =>
        expect(screen.getByRole("textbox", { name: "メモ" })).toHaveProperty(
          "value",
          "後で読み返す",
        ),
      );
      expect(screen.getByRole("button", { name: "メモを編集" })).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "ハイライトを削除" }));
      await waitFor(() => expect(backend.removeHighlight).toHaveBeenCalledWith("book-1", 41));
      expect(container.querySelector(".highlight-mark")).toBeNull();
    } finally {
      Reflect.deleteProperty(Range.prototype, "getClientRects");
      Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
    }
  });

  it("renders nested outline items, jumps on click, and highlights the active section", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 50;
    resolveDocument(pdfDocument);
    loader.loadPdfOutline.mockResolvedValue([
      {
        title: "第1章 はじめに",
        pageNumber: 1,
        children: [
          { title: "1.1 背景", pageNumber: 3, children: [] },
          { title: "1.2 目的", pageNumber: 7, children: [] },
        ],
      },
      { title: "第2章 設計", pageNumber: 12, children: [] },
      { title: "巻末資料", pageNumber: null, children: [] },
    ]);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(loader.loadPdfOutline).toHaveBeenCalled());
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    const introItem = await screen.findByRole("button", { name: /第1章 はじめに/ });
    expect(introItem.className).toContain("is-active");
    expect(screen.getByRole("button", { name: /巻末資料/ })).toHaveProperty("disabled", true);

    fireEvent.click(screen.getByRole("button", { name: /1\.2 目的/ }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(7));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /1\.2 目的/ }).className).toContain("is-active"),
    );

    fireEvent.click(screen.getByRole("button", { name: /第2章 設計/ }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(12));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /第2章 設計/ }).className).toContain("is-active"),
    );
  });

  it("clamps outline destinations to the document length", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 4;
    resolveDocument(pdfDocument);
    loader.loadPdfOutline.mockResolvedValue([
      { title: "巨大なセクション", pageNumber: 999, children: [] },
    ]);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(loader.loadPdfOutline).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));
    fireEvent.click(await screen.findByRole("button", { name: /巨大なセクション/ }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(4));
  });

  it("opens and closes the contents, bookmarks, and highlights with their keys", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.keyDown(window, { key: "T", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBe("目次");
    fireEvent.keyDown(window, { key: "B", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBe("ブックマーク");
    fireEvent.keyDown(window, { key: "H", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBe("ハイライト");
    fireEvent.keyDown(window, { key: "H", metaKey: true, shiftKey: true });
    expect(openSheetTitle()).toBeUndefined();
  });

  it("bookmarks the page and opens the View menu with their keys", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.keyDown(window, { key: "d", metaKey: true });
    await waitFor(() =>
      expect(backend.addBookmark).toHaveBeenCalledWith("book-1", { kind: "pdf", page: 1 }, 2),
    );

    fireEvent.keyDown(window, { key: "L", metaKey: true, shiftKey: true });
    expect(screen.getByRole("dialog", { name: "表示" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "L", metaKey: true, shiftKey: true });
    expect(screen.queryByRole("dialog", { name: "表示" })).toBeNull();
  });

  it("searches the indexed book, highlights excerpts, and jumps to a result page", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 6;
    resolveDocument(pdfDocument);
    backend.searchBook.mockResolvedValue([
      {
        pageNumber: 4,
        excerpt: "A bounded context builder keeps evidence visible.",
        matchCount: 2,
      },
      {
        pageNumber: 6,
        excerpt: "Another context builder appears here.",
        matchCount: 1,
      },
    ]);
    await render(<TestPdfReader book={makeBook("/book/1", 6)} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 500, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    let input = await screen.findByRole("searchbox", { name: "本の中を検索" });
    await waitFor(() => expect(globalThis.document.activeElement).toBe(input));

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(screen.queryByRole("searchbox", { name: "本の中を検索" })).toBeNull();

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    input = await screen.findByRole("searchbox", { name: "本の中を検索" });
    await waitFor(() => expect(globalThis.document.activeElement).toBe(input));
    fireEvent.change(input, { target: { value: "context builder" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() =>
      expect(backend.searchBook).toHaveBeenCalledWith("book-1", "context builder"),
    );
    expect(await screen.findByText("2ページで見つかりました")).toBeTruthy();
    expect(globalThis.document.querySelectorAll(".reader-search-excerpt mark")).toHaveLength(4);
    expect(screen.getByText("一致 2")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "4ページへ移動" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(4));
    expect(screen.getByRole("button", { name: "4ページへ移動" }).className).toContain("is-active");
  });

  it("keeps reading available when search fails", async () => {
    const pdfDocument = makeDocument();
    resolveDocument(pdfDocument);
    backend.searchBook.mockRejectedValue(new Error("search unavailable"));
    await render(<TestPdfReader book={makeBook("/book/1", 0)} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 500, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "本の中を検索" }));
    const input = await screen.findByRole("searchbox", { name: "本の中を検索" });
    fireEvent.change(input, { target: { value: "evidence" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "search unavailable");

    fireEvent.click(screen.getByRole("button", { name: "次のページ" }));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(2));
  });

  it("does not publish scale or text after an in-flight render is unmounted", async () => {
    let resolveRender!: () => void;
    const page = makePage({
      render: vi.fn(() => ({
        promise: new Promise<void>((resolve) => {
          resolveRender = resolve;
        }),
        cancel: vi.fn(),
      })),
    });
    const document = makeDocument(page);
    resolveDocument(document);
    const onPageChange = vi.fn();
    const { unmount } = await render(
      <TestPdfReader book={makeBook()} onPageChange={onPageChange} />,
    );
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 200, height: 100 } }]));
    await waitFor(() => expect(page.render).toHaveBeenCalled());
    onPageChange.mockClear();
    unmount();
    resolveRender();
    await act(async () => {});

    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("keeps the page layout, binding, and zoom in the view menu", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 6;
    resolveDocument(pdfDocument);
    window.localStorage.clear();
    await render(<TestPdfReader book={makeBook()} onPageChange={vi.fn()} />);
    act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 400, height: 300 } }]));
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenCalledWith(1));

    expect(screen.queryByRole("dialog", { name: "表示" })).toBeNull();
    const toggle = screen.getByRole("button", { name: "表示" });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "表示" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "片開き" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("左から右へ読みます。")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "右綴じ" }));
    expect(screen.getByRole("button", { name: "右綴じ" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("右から左へ読みます。")).toBeTruthy();
    expect(backend.saveBindingDirection).toHaveBeenLastCalledWith("book-1", "rtl");
    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    await waitFor(() =>
      expect(globalThis.document.querySelector(".pdf-spread")?.className).toBe(
        "pdf-spread is-spread is-rtl",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "左綴じ" }));
    expect(backend.saveBindingDirection).toHaveBeenLastCalledWith("book-1", "ltr");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "表示" })).toBeNull();
    fireEvent.click(toggle);
    fireEvent.click(globalThis.document.querySelector(".pdf-stage")!);
    expect(screen.queryByRole("dialog", { name: "表示" })).toBeNull();
    expect(screen.getByRole("region", { name: "PDFリーダー" }).className).toContain(
      "is-chrome-visible",
    );
  });

  it("zooms from the keyboard instead of zooming the whole window", async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    const zoomed = await screen.findByText(/%$/);
    const fitted = zoomed.textContent;

    expect(fireEvent.keyDown(window, { key: "=", metaKey: true })).toBe(false);
    await waitFor(() => expect(zoomed.textContent).not.toBe(fitted));
    expect(pressed("全体を表示")).toBe("false");
    fireEvent.keyDown(window, { key: "-", metaKey: true });
    await waitFor(() => expect(zoomed.textContent).toBe(fitted));

    expect(fireEvent.keyDown(window, { key: "2", metaKey: true })).toBe(false);
    expect(pressed("幅に合わせる")).toBe("true");
    fireEvent.keyDown(window, { key: "0", ctrlKey: true });
    expect(pressed("全体を表示")).toBe("true");
    expect(screen.getByRole("button", { name: "拡大" }).getAttribute("title")).toBe("拡大 (⌘+)");
    const fitWidth = screen.getByRole("button", { name: "幅に合わせる" });
    expect(fitWidth.getAttribute("aria-keyshortcuts")).toBe("Meta+2");
    expect(fitWidth.querySelector("kbd")?.textContent).toBe("⌘2");
  });

  it("shows one page at a time while fitting the width of a spread", async () => {
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 6;
    const { container } = await renderLoaded(pdfDocument, { ...makeBook(), pageLayout: "spread" });
    const spread = () => container.querySelector(".pdf-spread")?.className;
    await waitFor(() => expect(spread()).toBe("pdf-spread is-spread"));

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    fireEvent.click(screen.getByRole("button", { name: "幅に合わせる" }));
    await waitFor(() => expect(spread()).toBe("pdf-spread is-single"));
    expect(screen.getByRole("button", { name: "両開き" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("幅に合わせる間は1ページずつ表示します。")).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2));

    fireEvent.click(screen.getByRole("button", { name: "片開き" }));
    expect(screen.queryByText("幅に合わせる間は1ページずつ表示します。")).toBeNull();
    expect(screen.getByRole("button", { name: "幅に合わせる" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    await waitFor(() => expect(spread()).toBe("pdf-spread is-spread"));
    fireEvent.click(screen.getByRole("button", { name: "両開き" }));
    expect(screen.getByRole("button", { name: "全体を表示" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("opens with the binding the library kept", async () => {
    resolveDocument(makeDocument());
    window.localStorage.clear();
    await render(
      <TestPdfReader book={{ ...makeBook(), bindingDirection: "rtl" }} onPageChange={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    expect(screen.getByRole("button", { name: "右綴じ" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(backend.saveBindingDirection).not.toHaveBeenCalled();
  });
});

function pressed(name: string) {
  return screen.getByRole("button", { name }).getAttribute("aria-pressed");
}

async function renderLoaded(pdfDocument = makeDocument(), book = makeBook()) {
  resolveDocument(pdfDocument);
  const view = await render(<TestPdfReader book={book} onPageChange={vi.fn()} />);
  act(() => resize.callbacks.at(-1)?.([{ contentRect: { width: 500, height: 300 } }]));
  await waitFor(() =>
    expect(view.container.querySelector(".pdf-page[data-page='1']")).toBeTruthy(),
  );
  const stage = view.container.querySelector<HTMLElement>(".pdf-stage")!;
  return { ...view, stage, pdfDocument };
}

const savedHighlight = {
  id: 7,
  color: "green",
  text: "marked",
  location: { kind: "pdf", page: 1, rects: [{ x: 0, y: 0, width: 0.5, height: 0.5 }] },
  createdAt: "2026-11-25T00:00:00Z",
};

function placePage(container: HTMLElement) {
  const page = container.querySelector<HTMLElement>(".pdf-page[data-page='1']")!;
  page.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100);
  return page;
}

function highlightActions() {
  return screen.queryByRole("toolbar", { name: "ハイライト" });
}

function selectionOf(range: Range | null, text = "selected") {
  return {
    isCollapsed: range === null,
    rangeCount: range === null ? 0 : 1,
    getRangeAt: () => range,
    toString: () => text,
    removeAllRanges: vi.fn(),
  } as unknown as Selection;
}

describe("PdfReader edge cases", () => {
  it("turns pages the other way for right-to-left books", async () => {
    const { pdfDocument } = await renderLoaded(makeDocument(), {
      ...makeBook(),
      bindingDirection: "rtl",
    });

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(2));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    await waitFor(() => expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1));
    fireEvent.keyDown(window, { key: "a" });
    expect(pdfDocument.getPage).toHaveBeenLastCalledWith(1);
  });

  it("opens a highlight on click and closes it with a click, Escape, or a scroll", async () => {
    backend.listHighlights.mockResolvedValue([savedHighlight]);
    const { container, stage } = await renderLoaded();
    await waitFor(() => expect(container.querySelector(".highlight-mark")).toBeTruthy());
    placePage(container);

    fireEvent.click(stage, { clientX: 20, clientY: 20 });
    expect(highlightActions()).toBeTruthy();
    fireEvent.click(stage, { clientX: 20, clientY: 20 });
    expect(highlightActions()).toBeNull();

    fireEvent.click(stage, { clientX: 20, clientY: 20 });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(highlightActions()).toBeNull();

    fireEvent.click(stage, { clientX: 20, clientY: 20 });
    fireEvent.scroll(stage);
    expect(highlightActions()).toBeNull();

    fireEvent.click(stage, { clientX: 20, clientY: 500 });
    expect(highlightActions()).toBeNull();
  });

  it("leaves a click that ends a text selection to the selection", async () => {
    backend.listHighlights.mockResolvedValue([savedHighlight]);
    const { container, stage } = await renderLoaded();
    await waitFor(() => expect(container.querySelector(".highlight-mark")).toBeTruthy());
    placePage(container);
    vi.spyOn(window, "getSelection").mockReturnValue(
      selectionOf(globalThis.document.createRange()),
    );

    fireEvent.click(stage, { clientX: 20, clientY: 20 });

    expect(screen.queryByRole("toolbar", { name: "ハイライト" })).toBeNull();
  });

  it("offers no highlight colors for a selection outside the pages", async () => {
    const { stage } = await renderLoaded();
    fireEvent.mouseUp(stage);

    const outside = globalThis.document.createElement("p");
    outside.textContent = "outside";
    globalThis.document.body.append(outside);
    const range = globalThis.document.createRange();
    range.selectNodeContents(outside);
    vi.spyOn(window, "getSelection").mockReturnValue(selectionOf(range));
    fireEvent.mouseUp(stage);

    expect(screen.queryByRole("toolbar", { name: "選択した文章をハイライト" })).toBeNull();
    outside.remove();
  });

  it("keeps a selection and a highlight when saving or removing them fails", async () => {
    backend.listHighlights.mockResolvedValue([savedHighlight]);
    backend.addHighlight.mockRejectedValue(new Error("highlight not saved"));
    backend.removeHighlight.mockRejectedValue(new Error("highlight not removed"));
    const { container, stage } = await renderLoaded();
    await waitFor(() => expect(container.querySelector(".highlight-mark")).toBeTruthy());
    await waitFor(() => expect(loader.createPdfTextLayer).toHaveBeenCalled());
    const page = placePage(container);
    const span = globalThis.document.createElement("span");
    span.textContent = "Alpha Beta";
    page.querySelector(".text-layer")!.append(span);
    Object.defineProperty(Range.prototype, "getClientRects", {
      configurable: true,
      value: () => [new DOMRect(20, 10, 100, 10)],
    });
    Object.defineProperty(Range.prototype, "getBoundingClientRect", {
      configurable: true,
      value: () => new DOMRect(20, 10, 100, 10),
    });
    try {
      window.getSelection()!.selectAllChildren(span);
      fireEvent.mouseUp(stage);
      fireEvent.click(await screen.findByRole("button", { name: "黄色でハイライト" }));
      expect(await screen.findByText("highlight not saved")).toBeTruthy();
      expect(screen.getByRole("toolbar", { name: "選択した文章をハイライト" })).toBeTruthy();

      window.getSelection()!.removeAllRanges();
      fireEvent.click(stage, { clientX: 20, clientY: 20 });
      fireEvent.click(await screen.findByRole("button", { name: "ハイライトを削除" }));
      expect(await screen.findByText("highlight not removed")).toBeTruthy();
      expect(screen.getByRole("toolbar", { name: "ハイライト" })).toBeTruthy();
    } finally {
      Reflect.deleteProperty(Range.prototype, "getClientRects");
      Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
    }
  });

  it("warns when the binding cannot be saved", async () => {
    backend.saveBindingDirection.mockRejectedValue(new Error("not saved"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "表示" }));
    fireEvent.click(screen.getByRole("button", { name: "右綴じ" }));

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith("Saving the binding direction failed", expect.any(Error)),
    );
  });

  it("removes a bookmark from the bookmark panel", async () => {
    backend.listBookmarks.mockResolvedValue([
      { location: { kind: "pdf", page: 2 }, createdAt: "2026-06-23T00:00:00Z" },
    ]);
    const { container } = await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "ブックマークを開く" }));
    await screen.findByText("2ページ");
    const sheet = container.querySelector<HTMLElement>(".reader-bookmark-list")!;
    fireEvent.click(
      sheet.querySelector<HTMLElement>("[aria-label='2ページのブックマークを削除']")!,
    );

    await waitFor(() =>
      expect(backend.removeBookmark).toHaveBeenCalledWith("book-1", { kind: "pdf", page: 2 }),
    );
  });

  it.each([
    ["bookmarks", "listBookmarks"],
    ["highlights", "listHighlights"],
  ] as const)("shows why the %s could not be loaded", async (_, call) => {
    backend[call].mockRejectedValue(new Error(`${call} failed`));
    await renderLoaded();

    expect((await screen.findByRole("alert")).textContent).toBe(`${call} failed`);
  });

  it("says the table of contents is loading", async () => {
    loader.loadPdfOutline.mockReturnValue(new Promise(() => {}));
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "目次を開く" }));

    expect(screen.getByText("目次を読み込んでいます…")).toBeTruthy();
  });

  it("ignores an outline that arrives after the reader closed", async () => {
    let answer!: (outline: unknown[]) => void;
    loader.loadPdfOutline.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { unmount } = await renderLoaded();
    unmount();

    await act(async () => answer([{ title: "Late", pageNumber: 1, children: [] }]));
    expect(loader.loadPdfOutline).toHaveBeenCalled();
  });

  it("keeps editing the page number while digits are typed", async () => {
    await renderLoaded();

    fireEvent.click(screen.getByRole("button", { name: "ページ番号を指定" }));
    const input = screen.getByRole("textbox", { name: "ページ番号" });
    fireEvent.keyDown(input, { key: "2" });

    expect(screen.getByRole("textbox", { name: "ページ番号" })).toBeTruthy();
    expect(input.parentElement?.textContent).toContain("/ 2");
  });

  it("puts the bookmark of a one-page document at the start of the slider", async () => {
    backend.listBookmarks.mockResolvedValue([
      { location: { kind: "pdf", page: 1 }, createdAt: "2026-06-23T00:00:00Z" },
    ]);
    const pdfDocument = makeDocument();
    pdfDocument.numPages = 1;
    await renderLoaded(pdfDocument);

    const marker = await screen.findByRole("button", { name: "ブックマーク付きの1ページへ移動" });
    expect(marker.style.getPropertyValue("--bookmark-position")).toBe("0%");
  });

  it("previews the page under the pointer on the slider", async () => {
    const { container } = await renderLoaded();
    const slider = screen.getByRole("slider", { name: "ページスライダー" });
    vi.spyOn(slider.parentElement!, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 218, 30),
    );

    fireEvent.pointerMove(slider, { clientX: 209 });

    expect(container.querySelector(".reader-slider-hover-label")?.textContent).toBe("2 / 2");
  });
});
