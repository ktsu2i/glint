import { fireEvent, render as renderBase, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BookSummary } from "../../shared/api/books";
import { I18nProvider } from "../../shared/i18n/i18n";
import { LibrarySidebar } from "./LibrarySidebar";

function render(ui: ReactNode) {
  return renderBase(ui, {
    wrapper: ({ children }) => <I18nProvider initialLanguage="ja">{children}</I18nProvider>,
  });
}

const book: BookSummary = {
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
  shelf: "all" as const,
  search: null,
  busyBookId: "",
  onShelfChange: vi.fn(),
  onSearch: vi.fn(),
  onOpen: vi.fn(),
};

describe("LibrarySidebar", () => {
  it("counts every book on the whole library and marks it when shown", () => {
    const onShelfChange = vi.fn();
    const books: BookSummary[] = [
      book,
      { ...book, id: "unread", lastOpenedAt: "", format: "epub" },
    ];
    const { rerender } = render(
      <LibrarySidebar {...defaultProps} books={books} onShelfChange={onShelfChange} />,
    );

    // The whole library stands alone, without a group heading.
    expect(screen.queryByRole("group", { name: "本棚" })).toBeNull();
    const all = screen.getByRole("button", { name: "すべての本（2冊）" });
    expect(all.textContent).toBe("すべての本2");
    expect(all.getAttribute("aria-pressed")).toBe("true");
    // Reading status and format are filters in the top bar, not places in the sidebar.
    expect(screen.queryByRole("button", { name: /未読/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /EPUB/ })).toBeNull();
    fireEvent.click(all);
    expect(onShelfChange).toHaveBeenCalledWith("all");

    rerender(<LibrarySidebar {...defaultProps} books={books} shelf="collection:1" />);
    expect(
      screen.getByRole("button", { name: "すべての本（2冊）" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("opens the search from its field, or shows the search it is given", () => {
    const onSearch = vi.fn();
    const { rerender } = render(<LibrarySidebar {...defaultProps} onSearch={onSearch} />);

    fireEvent.click(screen.getByRole("button", { name: "本棚を検索（⌘F）" }));
    expect(onSearch).toHaveBeenCalledOnce();

    rerender(<LibrarySidebar {...defaultProps} search={<input aria-label="検索語" />} />);
    expect(screen.getByRole("textbox", { name: "検索語" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "本棚を検索（⌘F）" })).toBeNull();
  });

  it("continues the most recently opened book", () => {
    const onOpen = vi.fn();
    const older = { ...book, id: "older", title: "Older Notes", lastOpenedAt: "2026-06-01T00:00Z" };
    render(<LibrarySidebar {...defaultProps} books={[older, book]} onOpen={onOpen} />);

    const recent = screen.getByRole("region", { name: "最近開いた本" });
    expect(within(recent).getByRole("heading", { name: "Systems Guide" })).toBeTruthy();
    expect(within(recent).getByText("50 / 200ページ")).toBeTruthy();
    expect(recent.querySelector("img")).toHaveProperty("src", expect.stringContaining("/cover/1"));
    fireEvent.click(within(recent).getByRole("button", { name: "Systems Guideの続きを読む" }));
    expect(onOpen).toHaveBeenCalledWith(book);
  });

  it("skips missing files and invalid dates, with a placeholder when there is no cover", () => {
    const books: BookSummary[] = [
      { ...book, id: "latest", title: "Latest", coverUrl: "", lastOpenedAt: "2026-06-22T00:00Z" },
      { ...book, id: "missing", title: "Missing", available: false, lastOpenedAt: "2026-07-01" },
      { ...book, id: "broken", title: "Broken", lastOpenedAt: "not a date" },
    ];
    render(<LibrarySidebar {...defaultProps} books={books} busyBookId="latest" />);

    const recent = screen.getByRole("region", { name: "最近開いた本" });
    expect(within(recent).getByRole("heading", { name: "Latest" })).toBeTruthy();
    expect(recent.querySelector(".placeholder-cover")).not.toBeNull();
    expect(within(recent).getByRole("button", { name: "Latestの続きを読む" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(within(recent).getByText("開いています…")).toBeTruthy();
  });

  it("has no recent book before any book is opened", () => {
    render(<LibrarySidebar {...defaultProps} books={[{ ...book, lastOpenedAt: "" }]} />);
    expect(screen.queryByRole("region", { name: "最近開いた本" })).toBeNull();
  });
});
