import { fireEvent, render as renderBase, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BookSummary } from "../../shared/api/books";
import { Library } from "./Library";
import { I18nProvider } from "../../shared/i18n/i18n";

function render(ui: ReactNode) {
  return renderBase(ui, {
    wrapper: ({ children }) => <I18nProvider initialLanguage="ja">{children}</I18nProvider>,
  });
}

const availableBook: BookSummary = {
  id: "book-1",
  title: "Systems Guide",
  fileName: "systems.pdf",
  size: 42,
  pageCount: 200,
  lastPage: 50,
  importedAt: "2026-06-20T00:00:00Z",
  lastOpenedAt: "2026-06-21T00:00:00Z",
  coverUrl: "/cover/1",
  coverStatus: "ready",
  available: true,
};

const defaultProps = {
  books: [] as BookSummary[],
  loading: false,
  error: "",
  busyBookId: "",
  opening: false,
  onImport: vi.fn(),
  onOpen: vi.fn(),
  onRelink: vi.fn(),
  onRemove: vi.fn(),
  onRename: vi.fn(),
};

function shelfHeading(name: string) {
  const shelf = screen.getByRole("region", { name: "import済みの本" });
  return within(shelf).getByRole("heading", { name });
}

describe("Library", () => {
  it("decodes a cover during paint so WebKit does not leave it blank", () => {
    render(<Library {...defaultProps} books={[availableBook]} />);
    const card = screen.getByRole("button", { name: "Systems Guideを開く" });
    expect(card.querySelector("img")?.getAttribute("decoding")).toBe("sync");
  });

  it("drags a book card by its ID, but not while it is busy or being renamed", async () => {
    const { rerender } = render(<Library {...defaultProps} books={[availableBook]} />);
    const card = screen.getByRole("button", { name: "Systems Guideを開く" }).closest("article")!;
    expect(card.getAttribute("draggable")).toBe("true");
    expect(card.querySelector("img")?.getAttribute("draggable")).toBe("false");

    const setData = vi.fn();
    const transfer = { setData, effectAllowed: "all" };
    fireEvent.dragStart(card, { dataTransfer: transfer });
    expect(setData).toHaveBeenCalledWith("application/x-glint-book", "book-1");
    expect(transfer.effectAllowed).toBe("copy");

    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    expect(card.getAttribute("draggable")).toBe("false");

    rerender(<Library {...defaultProps} books={[availableBook]} busyBookId="book-1" />);
    expect(
      screen
        .getByRole("button", { name: "Systems Guideを開く" })
        .closest("article")
        ?.getAttribute("draggable"),
    ).toBe("false");
  });

  it("puts a book in a collection or takes it out from its menu", async () => {
    const onCollectionChange = vi.fn();
    const work = { id: 1, name: "Work", bookIds: ["book-1"] };
    const later = { id: 2, name: "Later", bookIds: [] };
    render(
      <Library
        {...defaultProps}
        books={[availableBook]}
        collections={[work, later]}
        onCollectionChange={onCollectionChange}
      />,
    );

    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションに追加" }));
    const workItem = await screen.findByRole("menuitemcheckbox", { name: "Work" });
    expect(workItem.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(workItem);
    expect(onCollectionChange).toHaveBeenLastCalledWith(work, availableBook, false);
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Later" }));
    expect(onCollectionChange).toHaveBeenLastCalledWith(later, availableBook, true);
  });

  it("offers collections without a handler and hides them when there are none", async () => {
    const { unmount } = render(<Library {...defaultProps} books={[availableBook]} />);
    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    await screen.findByRole("menuitem", { name: "名前を変更" });
    expect(screen.queryByRole("menuitem", { name: "コレクションに追加" })).toBeNull();
    unmount();

    render(
      <Library
        {...defaultProps}
        books={[availableBook]}
        collections={[{ id: 1, name: "Work", bookIds: [] }]}
      />,
    );
    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションに追加" }));
    fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Work" }));
  });

  it("offers PDF import from the empty state", () => {
    const onImport = vi.fn();
    render(<Library {...defaultProps} onImport={onImport} />);

    expect(screen.getByText("まだ本がありません")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "本を追加" }));
    expect(onImport).toHaveBeenCalledOnce();
  });

  it("shows covers, reading progress, and opens an available book", () => {
    const onOpen = vi.fn();
    render(<Library {...defaultProps} books={[availableBook]} onOpen={onOpen} />);

    const shelf = screen.getByRole("region", { name: "import済みの本" });
    expect(within(shelf).getByText("50 / 200ページ")).toBeTruthy();
    expect(within(shelf).getByText("PDF")).toBeTruthy();
    expect(within(shelf).getByRole("presentation")).toHaveProperty(
      "src",
      expect.stringContaining("/cover/1"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Systems Guideを開く" }));
    expect(onOpen).toHaveBeenCalledWith(availableBook);
  });

  it("has no shelf heading, only the covers in the given order", () => {
    const unopened = {
      ...availableBook,
      id: "book-2",
      title: "Fresh Book",
      lastOpenedAt: "",
      lastPage: 1,
    };
    render(<Library {...defaultProps} books={[availableBook, unopened]} />);

    expect(screen.queryByText("2冊")).toBeNull();
    const shelf = screen.getByRole("region", { name: "import済みの本" });
    expect(
      within(shelf)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ).toEqual(["Systems Guide", "Fresh Book"]);
    expect(within(shelf).getByText("まだ開いていません")).toBeTruthy();
    expect(within(shelf).queryByRole("button", { name: "続きを読む" })).toBeNull();
  });

  it("relinks a missing source PDF from its cover", () => {
    const onOpen = vi.fn();
    const onRelink = vi.fn();
    const missing = {
      ...availableBook,
      id: "missing",
      coverUrl: "",
      coverStatus: "failed" as const,
      available: false,
    };
    render(<Library {...defaultProps} books={[missing]} onOpen={onOpen} onRelink={onRelink} />);

    expect(screen.getByText("ファイルが見つかりません")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Systems Guideのファイルを再選択" }));
    expect(onRelink).toHaveBeenCalledWith(missing);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("offers relinking in the context menu of a missing book", async () => {
    const onRelink = vi.fn();
    const missing = { ...availableBook, id: "missing", available: false };
    render(<Library {...defaultProps} books={[missing]} onRelink={onRelink} />);

    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "ファイルを再選択…" }));
    expect(onRelink).toHaveBeenCalledWith(missing);
  });

  it("removes a book from its context menu", async () => {
    const onRemove = vi.fn();
    render(<Library {...defaultProps} books={[availableBook]} onRemove={onRemove} />);

    expect(screen.queryByRole("button", { name: /削除/ })).toBeNull();
    fireEvent.contextMenu(screen.getByRole("button", { name: "Systems Guideを開く" }));
    const menu = await screen.findByRole("menu", { name: "Systems Guideの操作" });
    expect(within(menu).queryByRole("menuitem", { name: "ファイルを再選択…" })).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "本棚から削除" }));
    expect(onRemove).toHaveBeenCalledWith(availableBook);
  });

  it("renames a book from its context menu and trims whitespace", async () => {
    const onRename = vi.fn();
    render(<Library {...defaultProps} books={[availableBook]} onRename={onRename} />);

    expect(screen.queryByRole("button", { name: /名前を変更/ })).toBeNull();
    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    const input = await screen.findByLabelText<HTMLInputElement>("Systems Guideの表示名");
    expect(input.value).toBe("Systems Guide");
    fireEvent.change(input, { target: { value: "  Real Title  " } });
    fireEvent.submit(input.closest("form")!);
    expect(onRename).toHaveBeenCalledWith(availableBook, "Real Title");
    expect(screen.queryByLabelText("Systems Guideの表示名")).toBeNull();
  });

  it("cancels with Escape and skips blank names on blur", async () => {
    const onRename = vi.fn();
    render(<Library {...defaultProps} books={[availableBook]} onRename={onRename} />);

    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    fireEvent.keyDown(await screen.findByLabelText("Systems Guideの表示名"), { key: "Escape" });
    expect(onRename).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Systems Guideの表示名")).toBeNull();

    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    const input = await screen.findByLabelText<HTMLInputElement>("Systems Guideの表示名");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.blur(input);
    expect(onRename).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Systems Guideの表示名")).toBeNull();
  });

  it("shows loading and error states", () => {
    const { rerender } = render(<Library {...defaultProps} loading />);
    expect(screen.getByRole("status")).toHaveProperty("textContent", "本棚を読み込んでいます…");

    rerender(<Library {...defaultProps} error="database error" />);
    expect(screen.getByRole("alert")).toHaveProperty(
      "textContent",
      expect.stringContaining("database error"),
    );
  });

  it("describes progress for every kind of book", () => {
    const opened = "2026-06-21T00:00:00Z";
    const books: BookSummary[] = [
      {
        ...availableBook,
        id: "epub-new",
        title: "EPUB new",
        format: "epub",
        pageCount: 0,
        lastOpenedAt: opened,
      },
      {
        ...availableBook,
        id: "epub-read",
        title: "EPUB read",
        format: "epub",
        pageCount: 10,
        lastPage: 5,
        lastOpenedAt: opened,
      },
      {
        ...availableBook,
        id: "pdf-counting",
        title: "PDF counting",
        pageCount: 0,
        lastPage: 7,
        lastOpenedAt: opened,
      },
      {
        ...availableBook,
        id: "pdf-new",
        title: "PDF new",
        pageCount: 0,
        lastPage: 1,
        lastOpenedAt: opened,
      },
    ];
    render(<Library {...defaultProps} books={books} />);
    const shelf = screen.getByRole("region", { name: "import済みの本" });

    expect(within(shelf).getAllByText("読み始める")).toHaveLength(2);
    expect(within(shelf).getByText("50%読了")).toBeTruthy();
    expect(within(shelf).getByText("7ページまで")).toBeTruthy();
    expect(within(shelf).getAllByText("EPUB").length).toBeGreaterThan(0);
  });

  it("says a missing book is being relinked", () => {
    render(
      <Library
        {...defaultProps}
        books={[{ ...availableBook, available: false }]}
        busyBookId="book-1"
      />,
    );

    expect(screen.getByText("選択中…")).toBeTruthy();
  });

  it("keeps editing a name while other keys are typed", async () => {
    render(<Library {...defaultProps} books={[availableBook]} />);

    fireEvent.contextMenu(shelfHeading("Systems Guide"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    fireEvent.keyDown(await screen.findByLabelText("Systems Guideの表示名"), { key: "a" });

    expect(screen.getByLabelText("Systems Guideの表示名")).toBeTruthy();
  });

  it("says a book is opening", () => {
    render(<Library {...defaultProps} books={[availableBook]} busyBookId="book-1" />);

    expect(screen.getAllByText("開いています…")).toHaveLength(1);
  });

  it("says when the filter hides every book, instead of the empty library", () => {
    render(<Library {...defaultProps} filtered />);

    expect(screen.getByRole("status")).toHaveProperty(
      "textContent",
      "この条件に合う本はありません。",
    );
    expect(screen.queryByText("まだ本がありません")).toBeNull();
  });
});
