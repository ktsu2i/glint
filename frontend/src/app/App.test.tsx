import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  listBooks: vi.fn(),
  markBookCoverFailed: vi.fn(),
  addBooks: vi.fn(),
  openBook: vi.fn(),
  pendingIndexBooks: vi.fn(),
  indexBookPages: vi.fn(),
  relinkBook: vi.fn(),
  removeBook: vi.fn(),
  renameBook: vi.fn(),
  saveBookCover: vi.fn(),
  saveReadingPosition: vi.fn(),
  generateCoverThumbnail: vi.fn(),
  getAccentSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  getLibrarySettings: vi.fn(),
  saveLibrarySettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  searchLibrary: vi.fn(),
  listCollections: vi.fn(),
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  removeCollection: vi.fn(),
  addBookToCollection: vi.fn(),
  removeBookFromCollection: vi.fn(),
}));

vi.mock("../features/library/api", () => ({
  listBooks: mocks.listBooks,
  markBookCoverFailed: mocks.markBookCoverFailed,
  addBooks: mocks.addBooks,
  openBook: mocks.openBook,
  pendingIndexBooks: mocks.pendingIndexBooks,
  relinkBook: mocks.relinkBook,
  removeBook: mocks.removeBook,
  renameBook: mocks.renameBook,
  saveBookCover: mocks.saveBookCover,
  getLibrarySettings: mocks.getLibrarySettings,
  saveLibrarySettings: mocks.saveLibrarySettings,
  searchLibrary: mocks.searchLibrary,
  listCollections: mocks.listCollections,
  createCollection: mocks.createCollection,
  renameCollection: mocks.renameCollection,
  removeCollection: mocks.removeCollection,
  addBookToCollection: mocks.addBookToCollection,
  removeBookFromCollection: mocks.removeBookFromCollection,
}));
vi.mock("../features/reader/api", () => ({
  saveReadingPosition: mocks.saveReadingPosition,
}));
vi.mock("../shared/api/settings", () => ({
  getAccentSettings: mocks.getAccentSettings,
  getAppearanceSettings: mocks.getAppearanceSettings,
  getLanguageSettings: mocks.getLanguageSettings,
  getTintSettings: async () => ({ enabled: false }),
  getReadAloudSettings: async () => ({ voice: "", rate: 1 }),
  saveAppearanceSettings: mocks.saveAppearanceSettings,
  saveLanguageSettings: mocks.saveLanguageSettings,
}));
const settingsEvents = vi.hoisted(() => ({
  appearance: [] as Array<(theme: string) => void>,
  language: [] as Array<(language: string) => void>,
}));
vi.mock("../shared/api/events", () => ({
  onAccentChanged: () => () => {},
  onTintChanged: () => () => {},
  onLibrarySettingsChanged: () => () => {},
  onReaderSettingsChanged: () => () => {},
  onReadAloudChanged: () => () => {},
  onAppearanceChanged: (callback: (theme: string) => void) => {
    settingsEvents.appearance.push(callback);
    return () => {
      settingsEvents.appearance = settingsEvents.appearance.filter((entry) => entry !== callback);
    };
  },
  onLanguageChanged: (callback: (language: string) => void) => {
    settingsEvents.language.push(callback);
    return () => {
      settingsEvents.language = settingsEvents.language.filter((entry) => entry !== callback);
    };
  },
}));
vi.mock("../features/library/indexer", () => ({
  indexBookPages: mocks.indexBookPages,
  isAbortError: () => false,
}));
vi.mock("../features/library/generateCover", () => ({
  generateCoverThumbnail: mocks.generateCoverThumbnail,
}));
const readerMounts = vi.hoisted(() => ({ count: 0 }));
vi.mock("../features/reader/pdf/PdfReader", async () => {
  const { useState } = await import("react");
  return {
    PdfReader: function PdfReader({
      book,
      initialPage,
      onPageChange,
      onBack,
    }: {
      book: { name: string; indexedPageCount: number } | null;
      initialPage: number;
      onPageChange: (page: number, pageCount: number) => void;
      onBack: () => void;
    }) {
      const [mount] = useState(() => (readerMounts.count += 1));
      return (
        <div data-testid="pdf-reader">
          <span>{book?.name ?? "no-book"}</span>
          <span>initial-{initialPage}</span>
          <span>mount-{mount}</span>
          <span>indexed-{book?.indexedPageCount}</span>
          <button type="button" onClick={() => onPageChange(4, 12)}>
            set-page
          </button>
          <button type="button" onClick={onBack}>
            back-to-library
          </button>
        </div>
      );
    },
  };
});
vi.mock("../features/reader/epub/EpubReader", () => ({
  EpubReader: ({ book, initialSection }: { book: { name: string }; initialSection: number }) => (
    <div data-testid="epub-reader">
      {book.name} section-{initialSection}
    </div>
  ),
}));
import App from "./App";

const openedBook = {
  id: "book-1",
  title: "Guide",
  name: "Guide.pdf",
  url: "/book/1",
  size: 10,
  initialPage: 3,
  indexedPageCount: 0,
  nextSegment: 1,
  coverStatus: "ready" as const,
};

const summary = {
  id: "book-1",
  title: "Guide",
  fileName: "Guide.pdf",
  size: 10,
  pageCount: 12,
  lastPage: 3,
  importedAt: "2026-06-21T00:00:00Z",
  lastOpenedAt: "2026-06-21T01:00:00Z",
  coverUrl: "/cover/1",
  coverStatus: "ready" as const,
  available: true,
};

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.clearAllMocks();
  document.body.className = "";
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.themePreference;
  document.documentElement.style.colorScheme = "";
  mocks.listBooks.mockResolvedValue([]);
  mocks.listCollections.mockResolvedValue([]);
  mocks.pendingIndexBooks.mockResolvedValue([]);
  mocks.indexBookPages.mockResolvedValue({ pageCount: 1, persistedCount: 1 });
  mocks.saveReadingPosition.mockResolvedValue(undefined);
  mocks.saveBookCover.mockResolvedValue(undefined);
  mocks.markBookCoverFailed.mockResolvedValue(undefined);
  mocks.generateCoverThumbnail.mockResolvedValue("data:image/png;base64,cover");
  mocks.getAppearanceSettings.mockResolvedValue({ theme: "system" });
  mocks.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
  mocks.getLanguageSettings.mockResolvedValue({ language: "ja" });
  mocks.getLibrarySettings.mockResolvedValue({ sortOrder: "recent" });
  mocks.saveLibrarySettings.mockImplementation(async (settings: unknown) => settings);
  mocks.saveAppearanceSettings.mockImplementation(async (theme: string) => ({ theme }));
  mocks.saveLanguageSettings.mockImplementation(async (language: string) => ({ language }));
  settingsEvents.appearance = [];
  settingsEvents.language = [];
});

// The top bar's button comes first; the empty library repeats it.
function addBookButton(): HTMLElement {
  const [button] = screen.getAllByRole("button", { name: "本を追加" });
  if (!button) {
    throw new Error("Add Book button not found");
  }
  return button;
}

describe("App", () => {
  it("resumes unfinished PDF indexing one book at a time on startup", async () => {
    const first = { id: "book-1", url: "/book/1", nextSegment: 3, total: 5 };
    const second = { id: "book-2", url: "/book/2", nextSegment: 1, total: 2 };
    mocks.pendingIndexBooks.mockResolvedValue([first, second]);
    let finishFirst!: (value: { pageCount: number; persistedCount: number }) => void;
    mocks.indexBookPages.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      }),
    );
    render(<App />);

    await waitFor(() => expect(mocks.indexBookPages).toHaveBeenCalledTimes(1));
    expect(mocks.indexBookPages.mock.calls[0]?.[0]).toEqual({
      id: "book-1",
      url: "/book/1",
      nextSegment: 3,
    });
    finishFirst({ pageCount: 5, persistedCount: 5 });
    await waitFor(() => expect(mocks.indexBookPages).toHaveBeenCalledTimes(2));
    expect(mocks.indexBookPages.mock.calls[1]?.[0]).toEqual({
      id: "book-2",
      url: "/book/2",
      nextSegment: 1,
    });
    expect(mocks.pendingIndexBooks).toHaveBeenCalledTimes(1);
  });

  it("defaults to English and follows a language saved in the settings window", async () => {
    mocks.getLanguageSettings.mockResolvedValue({ language: "en" });
    render(<App />);

    expect(await screen.findByText("No books yet")).toBeTruthy();
    expect(document.documentElement.lang).toBe("en");

    act(() => settingsEvents.language.forEach((callback) => callback("ja")));
    expect(await screen.findByText("まだ本がありません")).toBeTruthy();
    expect(document.documentElement.lang).toBe("ja");
    expect(mocks.saveLanguageSettings).not.toHaveBeenCalled();
  });

  it("starts in the library, imports a PDF, saves the reading position, and returns", async () => {
    let resolveEmpty!: (value: { books: (typeof openedBook)[]; failures: [] }) => void;
    mocks.addBooks.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveEmpty = resolve;
      }),
    );
    const { unmount } = render(<App />);

    expect(await screen.findByText("まだ本がありません")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "すべての本", level: 1 })).toBeTruthy();
    expect(screen.getByText("0冊")).toBeTruthy();

    fireEvent.click(addBookButton());
    expect(screen.getByText("選択しています…")).toBeTruthy();
    resolveEmpty({ books: [], failures: [] });
    await waitFor(() => expect(addBookButton()).toBeTruthy());

    mocks.addBooks.mockResolvedValueOnce({ books: [openedBook], failures: [] });
    fireEvent.click(addBookButton());
    await waitFor(() => expect(screen.getByText("initial-3")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "set-page" }));
    expect(mocks.saveReadingPosition).toHaveBeenCalledWith("book-1", 4, 12, "");

    mocks.listBooks.mockResolvedValue([{ ...summary, lastPage: 4 }]);
    mocks.openBook.mockResolvedValue({ ...openedBook, initialPage: 4 });
    fireEvent.click(screen.getByRole("button", { name: "back-to-library" }));
    expect(screen.queryByRole("button", { name: /読書に戻る/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Guideを開く" }));
    expect(await screen.findByText("initial-4")).toBeTruthy();
    unmount();
  });

  it("adds a book with Command-O and ignores repeats while the dialog is open", async () => {
    let resolveOpen!: (value: { books: []; failures: [] }) => void;
    mocks.addBooks.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOpen = resolve;
      }),
    );
    render(<App />);
    await screen.findByText("まだ本がありません");

    fireEvent.keyDown(window, { key: "o" });
    expect(mocks.addBooks).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "o", metaKey: true });
    await waitFor(() => expect(mocks.addBooks).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(window, { key: "O", metaKey: true });
    expect(mocks.addBooks).toHaveBeenCalledTimes(1);

    act(() => resolveOpen({ books: [], failures: [] }));
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: "本を追加" })[1]).toHaveProperty(
        "disabled",
        false,
      ),
    );
  });

  it("opens the library search in the sidebar with Command-F and closes it with Escape", async () => {
    render(<App />);
    await screen.findByText("まだ本がありません");

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    const searchBox = await screen.findByRole("searchbox", { name: "検索語" });
    expect(
      screen.getByText(
        "キーワードを入力すると、タイトルで本を探したり、準備済みのページを横断検索したりできます。",
      ),
    ).toBeTruthy();
    fireEvent.keyDown(searchBox, { key: "Escape" });
    expect(screen.queryByRole("searchbox", { name: "検索語" })).toBeNull();
    expect(await screen.findByText("まだ本がありません")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "本棚を検索（⌘F）" }));
    const reopened = await screen.findByRole("searchbox", { name: "検索語" });

    reopened.blur();
    fireEvent.keyDown(window, { key: "Escape", isComposing: true });
    expect(screen.getByRole("searchbox", { name: "検索語" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("searchbox", { name: "検索語" })).toBeNull();
  });

  it("searches the text of every book while typing, without pressing Return", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.searchLibrary.mockResolvedValue([
      {
        book: summary,
        totalMatches: 2,
        pages: [
          {
            pageNumber: 7,
            location: "page:7",
            headingPath: "",
            excerpt: "context builder",
            matchCount: 2,
          },
        ],
      },
    ]);
    render(<App />);
    await screen.findByRole("button", { name: "Guideを開く" });

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    const searchBox = await screen.findByRole("searchbox", { name: "検索語" });
    // The search waits for typing to pause; skip that wait on fake timers.
    vi.useFakeTimers();
    fireEvent.change(searchBox, { target: { value: "cont" } });
    fireEvent.change(searchBox, { target: { value: "context" } });
    await act(() => vi.advanceTimersByTimeAsync(250));

    expect(screen.getByRole("button", { name: "Guideの7ページを開く" })).toBeTruthy();
    expect(mocks.searchLibrary).toHaveBeenCalledOnce();
    expect(mocks.searchLibrary).toHaveBeenCalledWith("context");
  });

  it("opens a saved book at its reading position", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.openBook.mockResolvedValue(openedBook);
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "Guideを開く" }));
    expect(await screen.findByText("initial-3")).toBeTruthy();
    expect(mocks.openBook).toHaveBeenCalledWith("book-1");
  });

  it("keeps the reader mounted while the open book is indexed", async () => {
    readerMounts.count = 0;
    let finishIndexing!: (result: { pageCount: number; persistedCount: number }) => void;
    mocks.indexBookPages.mockReturnValueOnce(
      new Promise((resolve) => {
        finishIndexing = resolve;
      }),
    );
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.openBook.mockResolvedValue(openedBook);
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "Guideを開く" }));
    expect(await screen.findByText("indexed-0")).toBeTruthy();
    await waitFor(() => expect(mocks.indexBookPages).toHaveBeenCalled());
    act(() => finishIndexing({ pageCount: 1, persistedCount: 1 }));
    expect(await screen.findByText("indexed-1")).toBeTruthy();

    expect(screen.getByText("mount-1")).toBeTruthy();
    expect(readerMounts.count).toBe(1);
  });

  it("renames a saved book from its context menu", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.renameBook.mockResolvedValue({ ...summary, title: "Architecture Guide" });
    render(<App />);

    fireEvent.contextMenu(
      within(await screen.findByRole("region", { name: "import済みの本" })).getByRole("heading", {
        name: "Guide",
      }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    const input = await screen.findByLabelText("Guideの表示名");
    fireEvent.change(input, { target: { value: "Architecture Guide" } });
    fireEvent.blur(input);

    await waitFor(() =>
      expect(mocks.renameBook).toHaveBeenCalledWith("book-1", "Architecture Guide"),
    );
    expect(await screen.findAllByRole("heading", { name: "Architecture Guide" })).toHaveLength(2);
  });

  it("restores the theme and follows the theme saved in the settings window", async () => {
    mocks.getAppearanceSettings.mockResolvedValue({ theme: "dark" });
    render(<App />);

    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
    act(() => settingsEvents.appearance.forEach((callback) => callback("light")));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(mocks.saveAppearanceSettings).not.toHaveBeenCalled();
  });

  it("generates a pending cover without blocking the reader", async () => {
    mocks.addBooks.mockResolvedValue({
      books: [{ ...openedBook, coverStatus: "pending" }],
      failures: [],
    });
    render(<App />);
    await screen.findByText("まだ本がありません");

    fireEvent.click(addBookButton());
    await waitFor(() =>
      expect(mocks.saveBookCover).toHaveBeenCalledWith("book-1", "data:image/png;base64,cover"),
    );
    expect(screen.getByTestId("pdf-reader")).toBeTruthy();
  });

  it.each([
    [new Error("dialog failed"), "dialog failed"],
    ["unknown", "本を追加できませんでした。"],
  ])("shows PDF selection errors", async (reason, message) => {
    mocks.addBooks.mockRejectedValueOnce(reason);
    render(<App />);
    await screen.findByText("まだ本がありません");

    fireEvent.click(addBookButton());
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining(message),
    );
  });

  it("keeps several added books in the library and prepares each PDF in turn", async () => {
    const second = { ...openedBook, id: "book-2", url: "/book/2", coverStatus: "pending" };
    const epub = { ...openedBook, id: "book-3", url: "/book/3", format: "epub" };
    mocks.addBooks.mockResolvedValue({
      books: [{ ...openedBook, coverStatus: "pending" }, second, epub],
      failures: [],
    });
    mocks.indexBookPages.mockResolvedValue({ pageCount: 12, persistedCount: 12 });
    render(<App />);
    await screen.findByText("まだ本がありません");

    fireEvent.click(addBookButton());

    await waitFor(() => expect(mocks.indexBookPages).toHaveBeenCalledTimes(2));
    expect(mocks.saveBookCover.mock.calls).toEqual([
      ["book-1", "data:image/png;base64,cover"],
      ["book-2", "data:image/png;base64,cover"],
    ]);
    expect(mocks.generateCoverThumbnail.mock.calls).toEqual([["/book/1"], ["/book/2"]]);
    expect(mocks.indexBookPages.mock.calls.map(([target]) => target.id)).toEqual([
      "book-1",
      "book-2",
    ]);
    expect(screen.queryByTestId("pdf-reader")).toBeNull();
    expect(screen.queryByTestId("epub-reader")).toBeNull();
  });

  it("opens an EPUB without generating a PDF cover", async () => {
    mocks.addBooks.mockResolvedValue({
      books: [{ ...openedBook, name: "Guide.epub", format: "epub" }],
      failures: [],
    });
    render(<App />);
    await screen.findByText("まだ本がありません");

    fireEvent.click(addBookButton());

    expect((await screen.findByTestId("epub-reader")).textContent).toBe("Guide.epub section-3");
    expect(mocks.generateCoverThumbnail).not.toHaveBeenCalled();
  });

  it("filters the shelf from the top bar, within a collection, and leaves the search for the shelf", async () => {
    const unopened = { ...summary, id: "book-2", title: "Fresh", lastOpenedAt: "" };
    mocks.listBooks.mockResolvedValue([summary, unopened]);
    mocks.listCollections.mockResolvedValue([{ id: 7, name: "Work", bookIds: ["book-1"] }]);
    render(<App />);

    const places = await screen.findByRole("navigation", { name: "本棚とコレクション" });
    const all = await within(places).findByRole("button", { name: "すべての本（2冊）" });
    expect(all.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "本を絞り込む" }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "未読（1冊）" }));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    expect(screen.getByRole("heading", { name: "すべての本", level: 1 })).toBeTruthy();
    expect(screen.getByText("1冊 · 未読")).toBeTruthy();
    const shelf = screen.getByRole("region", { name: "import済みの本" });
    expect(
      within(shelf)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ).toEqual(["Fresh"]);

    // The filter stays when the shelf changes, so it narrows the collection too.
    fireEvent.click(await within(places).findByRole("button", { name: "Work（1冊）" }));
    expect(screen.getByRole("heading", { name: "Work", level: 1 })).toBeTruthy();
    expect(screen.getByText("0冊 · 未読")).toBeTruthy();
    expect(screen.getByText("この条件に合う本はありません。")).toBeTruthy();

    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(await screen.findByRole("searchbox", { name: "検索語" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "本棚を検索", level: 1 })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /本を絞り込む/ })).toBeNull();

    fireEvent.click(within(places).getByRole("button", { name: "すべての本（2冊）" }));
    expect(screen.queryByRole("searchbox", { name: "検索語" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "本を絞り込む: 未読" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "絞り込みを解除" }));
    await waitFor(() => expect(screen.getByText("2冊")).toBeTruthy());
  });

  it("shows a collection on the shelf, changes its books from the menu, and leaves it when deleted", async () => {
    const other = { ...summary, id: "book-2", title: "Other" };
    mocks.listBooks.mockResolvedValue([summary, other]);
    let work = { id: 7, name: "Work", bookIds: ["book-1"] };
    mocks.listCollections.mockImplementation(async () => [work]);
    mocks.addBookToCollection.mockImplementation(async () => {
      work = { ...work, bookIds: ["book-1", "book-2"] };
    });
    mocks.removeBookFromCollection.mockImplementation(async () => {
      work = { ...work, bookIds: ["book-2"] };
    });
    render(<App />);

    const filters = await screen.findByRole("navigation", { name: "本棚とコレクション" });
    fireEvent.click(await within(filters).findByRole("button", { name: "Work（1冊）" }));
    expect(screen.getByRole("heading", { name: "Work", level: 1 })).toBeTruthy();
    const shelf = screen.getByRole("region", { name: "import済みの本" });
    expect(
      within(shelf)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ).toEqual(["Guide"]);

    fireEvent.click(within(filters).getByRole("button", { name: "すべての本（2冊）" }));
    fireEvent.contextMenu(screen.getByRole("button", { name: "Otherを開く" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションに追加" }));
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Work" }));
    await waitFor(() => expect(mocks.addBookToCollection).toHaveBeenCalledWith(7, "book-2"));
    // The open menu hides the rest of the page from assistive technology.
    expect(
      await within(filters).findByRole("button", { name: "Work（2冊）", hidden: true }),
    ).toBeTruthy();
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Work" }));
    await waitFor(() => expect(mocks.removeBookFromCollection).toHaveBeenCalledWith(7, "book-2"));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    fireEvent.click(await within(filters).findByRole("button", { name: "Work（1冊）" }));
    mocks.removeCollection.mockResolvedValueOnce(false);
    fireEvent.contextMenu(within(filters).getByRole("button", { name: "Work（1冊）" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションを削除" }));
    await waitFor(() => expect(mocks.removeCollection).toHaveBeenCalledWith(7));
    expect(screen.getByRole("heading", { name: "Work", level: 1 })).toBeTruthy();

    mocks.removeCollection.mockImplementationOnce(async () => {
      mocks.listCollections.mockResolvedValue([]);
      return true;
    });
    fireEvent.contextMenu(within(filters).getByRole("button", { name: "Work（1冊）" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションを削除" }));
    expect(await screen.findByRole("heading", { name: "すべての本", level: 1 })).toBeTruthy();
  });

  it("keeps the shown collection when another collection is deleted", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.listCollections.mockResolvedValue([
      { id: 1, name: "Shown", bookIds: [] },
      { id: 2, name: "Gone", bookIds: [] },
    ]);
    mocks.removeCollection.mockImplementation(async () => {
      mocks.listCollections.mockResolvedValue([]);
      return true;
    });
    render(<App />);

    const filters = await screen.findByRole("navigation", { name: "本棚とコレクション" });
    fireEvent.click(await within(filters).findByRole("button", { name: "Shown（0冊）" }));
    fireEvent.contextMenu(within(filters).getByRole("button", { name: "Gone（0冊）" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションを削除" }));
    // The shown collection went too, so the title falls back to the group's name.
    expect(await screen.findByRole("heading", { name: "コレクション", level: 1 })).toBeTruthy();
  });

  it("hides and shows the sidebar, and keeps it hidden after reading", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.openBook.mockResolvedValue(openedBook);
    render(<App />);

    await screen.findByRole("navigation", { name: "本棚とコレクション" });
    fireEvent.click(screen.getByRole("button", { name: "サイドバーを隠す" }));
    expect(screen.queryByRole("navigation", { name: "本棚とコレクション" })).toBeNull();

    fireEvent.click(await screen.findByRole("button", { name: "Guideを開く" }));
    fireEvent.click(await screen.findByRole("button", { name: "back-to-library" }));
    expect(await screen.findByRole("button", { name: "サイドバーを表示" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "本棚とコレクション" })).toBeNull();

    fireEvent.keyDown(window, { key: "b", metaKey: true });
    expect(screen.getByRole("navigation", { name: "本棚とコレクション" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "s", metaKey: true });
    expect(screen.getByRole("navigation", { name: "本棚とコレクション" })).toBeTruthy();
    fireEvent.keyDown(window, { key: "B", ctrlKey: true });
    expect(screen.queryByRole("navigation", { name: "本棚とコレクション" })).toBeNull();
  });

  it("names a new collection with ⌘N, showing the sidebar, and drops it when the sidebar hides", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "サイドバーを隠す" }));
    fireEvent.keyDown(window, { key: "n" });
    expect(screen.queryByRole("navigation", { name: "本棚とコレクション" })).toBeNull();
    fireEvent.keyDown(window, { key: "n", metaKey: true });
    const input = await screen.findByRole("textbox", { name: "コレクション名" });
    expect(document.activeElement).toBe(input);

    fireEvent.click(screen.getByRole("button", { name: "サイドバーを隠す" }));
    fireEvent.click(screen.getByRole("button", { name: "サイドバーを表示" }));
    expect(screen.queryByRole("textbox", { name: "コレクション名" })).toBeNull();

    fireEvent.keyDown(window, { key: "N", ctrlKey: true });
    expect(await screen.findByRole("textbox", { name: "コレクション名" })).toBeTruthy();
  });

  it("shows the sidebar to search, and leaves the search when it is hidden", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "サイドバーを隠す" }));
    fireEvent.keyDown(window, { key: "f", metaKey: true });
    expect(await screen.findByRole("searchbox", { name: "検索語" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "本棚を検索", level: 1 })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "サイドバーを隠す" }));
    expect(screen.queryByRole("searchbox", { name: "検索語" })).toBeNull();
    expect(screen.getByRole("heading", { name: "すべての本", level: 1 })).toBeTruthy();
  });

  it("renames the book that was last open", async () => {
    mocks.listBooks.mockResolvedValue([summary]);
    mocks.openBook.mockResolvedValue(openedBook);
    mocks.renameBook.mockResolvedValue({ ...summary, title: "Architecture Guide" });
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "Guideを開く" }));
    fireEvent.click(await screen.findByRole("button", { name: "back-to-library" }));
    fireEvent.contextMenu(
      within(await screen.findByRole("region", { name: "import済みの本" })).getByRole("heading", {
        name: "Guide",
      }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    const input = await screen.findByLabelText("Guideの表示名");
    fireEvent.change(input, { target: { value: "Architecture Guide" } });
    fireEvent.blur(input);

    expect(await screen.findAllByRole("heading", { name: "Architecture Guide" })).toHaveLength(2);
  });
});
