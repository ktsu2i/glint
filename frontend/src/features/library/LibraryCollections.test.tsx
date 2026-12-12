import {
  createEvent,
  fireEvent,
  render as renderBase,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BookSummary } from "../../shared/api/books";
import { I18nProvider } from "../../shared/i18n/i18n";
import { LibraryCollections } from "./LibraryCollections";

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
  coverUrl: "",
  coverStatus: "ready",
  available: true,
};

const work = { id: 1, name: "Work", bookIds: ["book-1", "removed"] };
const later = { id: 2, name: "Later", bookIds: [] };

function props(overrides: Partial<Parameters<typeof LibraryCollections>[0]> = {}) {
  return {
    books: [book],
    collections: [work, later],
    filter: "all" as const,
    onFilterChange: vi.fn(),
    onCreate: vi.fn(async () => true),
    onRename: vi.fn(async () => true),
    onRemove: vi.fn(async () => true),
    onAddBook: vi.fn(async () => true),
    ...overrides,
  };
}

// A fake DataTransfer, since jsdom has none.
function dataTransfer(data: Record<string, string>) {
  return {
    types: Object.keys(data),
    getData: (type: string) => data[type] ?? "",
    setData: vi.fn(),
    dropEffect: "none",
    effectAllowed: "all",
  };
}

// jsdom drops relatedTarget from drag events, so it is set on the event here.
function leave(item: HTMLElement, relatedTarget: Element) {
  const event = createEvent.dragLeave(item, { dataTransfer: dataTransfer({}) });
  Object.defineProperty(event, "relatedTarget", { value: relatedTarget });
  fireEvent(item, event);
}

const bookDrag = { "application/x-glint-book": "book-1" };

describe("LibraryCollections", () => {
  it("lists collections with the books still in the library and filters by one", () => {
    const onFilterChange = vi.fn();
    render(<LibraryCollections {...props({ onFilterChange, filter: "collection:2" })} />);

    const group = screen.getByRole("group", { name: "コレクション" });
    const workItem = within(group).getByRole("button", { name: "Work（1冊）" });
    expect(workItem.getAttribute("aria-pressed")).toBe("false");
    expect(
      within(group).getByRole("button", { name: "Later（0冊）" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByText(/ドラッグして追加/)).toBeNull();
    fireEvent.click(workItem);
    expect(onFilterChange).toHaveBeenCalledWith("collection:1");
  });

  it("explains how to start when there are no collections", () => {
    render(<LibraryCollections {...props({ collections: [] })} />);
    expect(screen.getByText("＋でコレクションを作り、本をドラッグして追加できます。")).toBeTruthy();
  });

  it("creates a collection with a trimmed name, and cancels a blank or escaped one", () => {
    const onCreate = vi.fn(async () => true);
    render(<LibraryCollections {...props({ onCreate, collections: [] })} />);

    fireEvent.click(screen.getByRole("button", { name: "新しいコレクション" }));
    expect(screen.queryByText(/ドラッグして追加/)).toBeNull();
    const input = screen.getByRole("textbox", { name: "コレクション名" });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "  Work  " } });
    fireEvent.submit(input.closest("form")!);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith("Work");
    expect(screen.queryByRole("textbox", { name: "コレクション名" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "新しいコレクション" }));
    fireEvent.blur(screen.getByRole("textbox", { name: "コレクション名" }));
    fireEvent.click(screen.getByRole("button", { name: "新しいコレクション" }));
    const escaped = screen.getByRole("textbox", { name: "コレクション名" });
    fireEvent.change(escaped, { target: { value: "Skipped" } });
    fireEvent.keyDown(escaped, { key: "a" });
    fireEvent.keyDown(escaped, { key: "Escape" });
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("textbox", { name: "コレクション名" })).toBeNull();
  });

  it("renames a collection from its menu and keeps an unchanged name", async () => {
    const onRename = vi.fn(async () => true);
    render(<LibraryCollections {...props({ onRename })} />);

    fireEvent.contextMenu(screen.getByRole("button", { name: "Work（1冊）" }));
    const menu = await screen.findByRole("menu", { name: "Workの操作" });
    fireEvent.click(within(menu).getByRole("menuitem", { name: "名前を変更" }));
    const input = await screen.findByRole<HTMLInputElement>("textbox", {
      name: "Workの新しい名前",
    });
    expect(input.value).toBe("Work");
    fireEvent.blur(input);
    expect(onRename).not.toHaveBeenCalled();

    fireEvent.contextMenu(screen.getByRole("button", { name: "Work（1冊）" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "名前を変更" }));
    const renamed = await screen.findByRole("textbox", { name: "Workの新しい名前" });
    fireEvent.change(renamed, { target: { value: "Projects" } });
    fireEvent.submit(renamed.closest("form")!);
    expect(onRename).toHaveBeenCalledWith(1, "Projects");
  });

  it("deletes a collection from its menu", async () => {
    const onRemove = vi.fn(async () => true);
    render(<LibraryCollections {...props({ onRemove })} />);

    fireEvent.contextMenu(screen.getByRole("button", { name: "Later（0冊）" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "コレクションを削除" }));
    expect(onRemove).toHaveBeenCalledWith(2);
  });

  it("marks a collection while a book is dragged over it and adds the dropped book", () => {
    const onAddBook = vi.fn(async () => true);
    render(<LibraryCollections {...props({ onAddBook })} />);
    const item = screen.getByRole("button", { name: "Later（0冊）" });
    const label = within(item).getByText("Later");

    const enter = dataTransfer(bookDrag);
    expect(fireEvent.dragEnter(item, { dataTransfer: enter })).toBe(false);
    expect(enter.dropEffect).toBe("copy");
    expect(Object.hasOwn(item.dataset, "dropTarget")).toBe(true);
    // Moving onto the item's own label keeps the mark.
    leave(item, label);
    expect(Object.hasOwn(item.dataset, "dropTarget")).toBe(true);
    leave(item, document.body);
    expect(Object.hasOwn(item.dataset, "dropTarget")).toBe(false);

    fireEvent.dragOver(item, { dataTransfer: dataTransfer(bookDrag) });
    expect(Object.hasOwn(item.dataset, "dropTarget")).toBe(true);
    fireEvent.drop(item, { dataTransfer: dataTransfer(bookDrag) });
    expect(Object.hasOwn(item.dataset, "dropTarget")).toBe(false);
    expect(onAddBook).toHaveBeenCalledWith(2, "book-1");
  });

  it("ignores files and text dragged in from elsewhere", () => {
    const onAddBook = vi.fn(async () => true);
    render(<LibraryCollections {...props({ onAddBook })} />);
    const item = screen.getByRole("button", { name: "Later（0冊）" });

    fireEvent.dragOver(item, {
      dataTransfer: dataTransfer({ "text/uri-list": "https://example.com" }),
    });
    expect(Object.hasOwn(item.dataset, "dropTarget")).toBe(false);
    fireEvent.drop(item, { dataTransfer: dataTransfer({ "text/plain": "hello" }) });
    expect(onAddBook).not.toHaveBeenCalled();
  });
});
