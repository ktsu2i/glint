import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type * as Indexer from "./indexer";

const backend = vi.hoisted(() => ({
  markBookCoverFailed: vi.fn(),
  pendingIndexBooks: vi.fn(),
  saveBookCover: vi.fn(),
  generateCoverThumbnail: vi.fn(),
  indexBookPages: vi.fn(),
}));
vi.mock("./api", () => ({
  markBookCoverFailed: backend.markBookCoverFailed,
  pendingIndexBooks: backend.pendingIndexBooks,
  saveBookCover: backend.saveBookCover,
}));
vi.mock("./generateCover", () => ({ generateCoverThumbnail: backend.generateCoverThumbnail }));
vi.mock("./indexer", async (importOriginal) => ({
  ...(await importOriginal<typeof Indexer>()),
  indexBookPages: backend.indexBookPages,
}));

import type { BookFile } from "../../shared/api/books";
import { AbortError } from "./indexer";
import { useBookIndexing, useCoverGeneration } from "./useBookPreparation";

const pendingCover = { id: "book-1", url: "/book/1", coverStatus: "pending" } as BookFile;
const book = { id: "book-1", url: "/book/1", nextSegment: 1 };

beforeEach(() => {
  vi.clearAllMocks();
  backend.pendingIndexBooks.mockResolvedValue([]);
});

describe("useCoverGeneration", () => {
  it("marks the cover as failed, even when that fails too", async () => {
    backend.generateCoverThumbnail.mockRejectedValue(new Error("no page"));
    backend.markBookCoverFailed.mockRejectedValue(new Error("no database"));
    const onSettled = vi.fn(async () => {});
    const { result } = renderHook(() => useCoverGeneration(onSettled));

    await act(() => result.current(pendingCover));

    expect(backend.markBookCoverFailed).toHaveBeenCalledWith("book-1");
    expect(onSettled).toHaveBeenCalled();
  });
});

describe("useBookIndexing", () => {
  it("skips books without a file and books already being indexed", async () => {
    let finish!: (result: { pageCount: number; persistedCount: number }) => void;
    backend.indexBookPages.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const onIndexed = vi.fn();
    const { result } = renderHook(() => useBookIndexing(onIndexed));

    await act(() => result.current({ ...book, url: "" }));
    const first = result.current(book);
    await act(() => result.current(book));
    await act(async () => {
      finish({ pageCount: 1, persistedCount: 1 });
      await first;
    });

    expect(backend.indexBookPages).toHaveBeenCalledOnce();
    expect(onIndexed).toHaveBeenCalledOnce();
  });

  it("stays quiet about cancelled indexing and warns about failures", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    backend.indexBookPages
      .mockRejectedValueOnce(new AbortError())
      .mockRejectedValueOnce(new Error("broken"));
    const { result } = renderHook(() => useBookIndexing(vi.fn()));

    await act(() => result.current(book));
    expect(warn).not.toHaveBeenCalled();

    await act(() => result.current(book));
    expect(warn).toHaveBeenCalledWith("Book indexing failed", expect.any(Error));
  });

  it("warns when the books to index cannot be listed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    backend.pendingIndexBooks.mockRejectedValue(new Error("no database"));

    renderHook(() => useBookIndexing(vi.fn()));

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith("Listing books to index failed", expect.any(Error)),
    );
  });

  it("cancels running indexing when unmounted", async () => {
    let signal!: AbortSignal;
    backend.indexBookPages.mockImplementation(
      (_book: unknown, options: { signal: AbortSignal }) => {
        signal = options.signal;
        return new Promise(() => {});
      },
    );
    const { result, unmount } = renderHook(() => useBookIndexing(vi.fn()));
    void result.current(book);
    await waitFor(() => expect(backend.indexBookPages).toHaveBeenCalled());

    unmount();

    expect(signal.aborted).toBe(true);
  });

  it("stops resuming the books left to index when unmounted", async () => {
    let listed!: (targets: (typeof book)[]) => void;
    backend.pendingIndexBooks.mockReturnValue(
      new Promise((resolve) => {
        listed = resolve;
      }),
    );
    const { unmount } = renderHook(() => useBookIndexing(vi.fn()));
    unmount();

    await act(async () => listed([book]));

    expect(backend.indexBookPages).not.toHaveBeenCalled();
  });
});
