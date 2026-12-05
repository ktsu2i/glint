import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  openBook: vi.fn(),
  openBookFile: vi.fn(),
  relinkBook: vi.fn(),
  removeBook: vi.fn(),
  renameBook: vi.fn(),
}));
vi.mock("./api", () => backend);

import type { BookFile, BookSummary } from "../../shared/api/books";
import { I18nProvider, resources } from "../../shared/i18n/i18n";
import { useLibraryActions } from "./useLibraryActions";
import type { LibraryBooks } from "./useLibraryBooks";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

const summary = { id: "book-1", title: "Guide", available: true } as BookSummary;
const opened = {
  id: "book-1",
  url: "/book/1",
  initialPage: 3,
  initialCfi: "epubcfi(/6/2)",
} as BookFile;
const messages = resources.en.translation;

function renderActions() {
  const library = {
    refresh: vi.fn(async () => {}),
    setError: vi.fn(),
    replaceBook: vi.fn(),
  } as unknown as LibraryBooks;
  const onOpen = vi.fn();
  const onRenamed = vi.fn();
  const { result } = renderHook(() => useLibraryActions(library, { onOpen, onRenamed }), {
    wrapper,
  });
  return { result, library, onOpen, onRenamed };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useLibraryActions", () => {
  it("does not open a book whose file is missing", async () => {
    const { result, onOpen } = renderActions();

    await act(() => result.current.openBook({ ...summary, available: false }));

    expect(backend.openBook).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("opens a book at a page from the start of that page", async () => {
    backend.openBook.mockResolvedValue(opened);
    const { result, onOpen } = renderActions();

    await act(() => result.current.openBookAtPage(summary, 12));

    expect(onOpen).toHaveBeenCalledWith({ ...opened, initialPage: 12, initialCfi: "" });
  });

  it("shows why a book could not be opened and refreshes the library", async () => {
    backend.openBook.mockRejectedValue("gone");
    const { result, library } = renderActions();

    await act(() => result.current.openBook(summary));

    expect(library.setError).toHaveBeenLastCalledWith(messages["error.openBook"]);
    expect(library.refresh).toHaveBeenCalled();
    expect(result.current.busyBookId).toBe("");
  });

  it("refreshes the library only after a book was removed", async () => {
    backend.removeBook.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { result, library } = renderActions();

    await act(() => result.current.removeBook(summary));
    expect(library.refresh).not.toHaveBeenCalled();

    await act(() => result.current.removeBook(summary));
    expect(library.refresh).toHaveBeenCalledOnce();
  });

  it.each([
    ["removeBook", "error.removeBook"],
    ["renameBook", "error.renameBook"],
    ["relinkBook", "error.relinkBook"],
  ] as const)("shows why %s failed", async (action, key) => {
    backend[action].mockRejectedValue("failed");
    const { result, library } = renderActions();

    await act(() => result.current[action](summary, "name"));

    expect(library.setError).toHaveBeenLastCalledWith(messages[key]);
    expect(result.current.busyBookId).toBe("");
  });

  it("opens a relinked book, and does nothing when the dialog was cancelled", async () => {
    backend.relinkBook.mockResolvedValueOnce({ ...opened, url: "" }).mockResolvedValueOnce(opened);
    const { result, library, onOpen } = renderActions();

    await act(() => result.current.relinkBook(summary));
    expect(onOpen).not.toHaveBeenCalled();

    await act(() => result.current.relinkBook(summary));
    expect(onOpen).toHaveBeenCalledWith(opened);
    expect(library.refresh).toHaveBeenCalledOnce();
  });
});
