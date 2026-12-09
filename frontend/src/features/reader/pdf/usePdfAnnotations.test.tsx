import { act, renderHook, waitFor } from "@testing-library/react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  addBookmark: vi.fn(),
  addHighlight: vi.fn(),
  changeHighlightColor: vi.fn(),
  changeHighlightNote: vi.fn(),
  listBookmarks: vi.fn(),
  listHighlights: vi.fn(),
  removeBookmark: vi.fn(),
  removeHighlight: vi.fn(),
}));
vi.mock("../api", () => backend);

import type { BookFile } from "../../../shared/api/books";
import { I18nProvider, resources } from "../../../shared/i18n/i18n";
import type { PdfHighlight } from "../api";
import { usePdfBookmarks, usePdfHighlights } from "./usePdfAnnotations";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

const book = { id: "book-1" } as BookFile;
const document = { numPages: 10 } as PDFDocumentProxy;

function highlight(id: number, page: number): PdfHighlight {
  return {
    id,
    color: "yellow",
    text: `text ${id}`,
    note: "",
    location: { kind: "pdf", page, rects: [] },
    createdAt: "",
  };
}

function bookmark(page: number) {
  return { location: { kind: "pdf" as const, page }, createdAt: "" };
}

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.clearAllMocks();
  backend.listBookmarks.mockResolvedValue([]);
  backend.listHighlights.mockResolvedValue([]);
});

describe("usePdfBookmarks", () => {
  it("does nothing before the document loads", async () => {
    const { result } = renderHook(() => usePdfBookmarks(book, null, 1), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(() => result.current.toggleCurrentPage());

    expect(backend.addBookmark).not.toHaveBeenCalled();
  });

  it("keeps the bookmarks in page order and ignores toggles while saving", async () => {
    backend.listBookmarks.mockResolvedValue([bookmark(7)]);
    const saving = pending<ReturnType<typeof bookmark>>();
    backend.addBookmark.mockReturnValue(saving.promise);
    const { result } = renderHook(() => usePdfBookmarks(book, document, 3), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => void result.current.toggleCurrentPage());
    await act(() => result.current.toggleCurrentPage());
    await act(async () => saving.resolve(bookmark(3)));

    expect(backend.addBookmark).toHaveBeenCalledOnce();
    expect(result.current.pageBookmarks.map((entry) => entry.location.page)).toEqual([3, 7]);
  });
});

describe("usePdfHighlights", () => {
  it("orders highlights by page, then by when they were made", async () => {
    backend.listHighlights.mockResolvedValue([highlight(3, 2), highlight(2, 1), highlight(1, 2)]);
    const { result } = renderHook(() => usePdfHighlights(book, document), { wrapper });

    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.highlights.map((entry) => entry.id)).toEqual([2, 1, 3]);
  });

  it("does not save a selection before the document loads", async () => {
    const { result } = renderHook(() => usePdfHighlights(book, null), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.saveSelection([], "yellow");
    });

    expect(saved).toBe(false);
  });

  it("keeps the parts of a selection that were saved and explains the rest", async () => {
    backend.addHighlight.mockResolvedValueOnce(highlight(1, 1)).mockRejectedValueOnce("disk full");
    const { result } = renderHook(() => usePdfHighlights(book, document), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.saveSelection(
        [
          { pageNumber: 1, text: "one", rects: [] },
          { pageNumber: 2, text: "two", rects: [] },
        ],
        "green",
      );
    });

    expect(saved).toBe(false);
    expect(result.current.highlights.map((entry) => entry.id)).toEqual([1]);
    expect(result.current.error).toBe(resources.en.translation["error.saveHighlight"]);
  });

  it("recolors only the chosen highlight", async () => {
    backend.listHighlights.mockResolvedValue([highlight(1, 1), highlight(2, 1)]);
    backend.changeHighlightColor.mockResolvedValue("pink");
    const { result } = renderHook(() => usePdfHighlights(book, document), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(() => result.current.recolor(2, "pink"));

    expect(result.current.highlights.map((entry) => entry.color)).toEqual(["yellow", "pink"]);
  });

  it("saves a note on only the chosen highlight", async () => {
    backend.listHighlights.mockResolvedValue([highlight(1, 1), highlight(2, 1)]);
    backend.changeHighlightNote.mockResolvedValue("revisit");
    const { result } = renderHook(() => usePdfHighlights(book, document), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.saveNote(2, " revisit ");
    });

    expect(saved).toBe(true);
    expect(backend.changeHighlightNote).toHaveBeenCalledWith("book-1", 2, " revisit ");
    expect(result.current.highlights.map((entry) => entry.note)).toEqual(["", "revisit"]);
  });

  it("reports a note that could not be saved", async () => {
    backend.listHighlights.mockResolvedValue([highlight(1, 1)]);
    backend.changeHighlightNote.mockRejectedValue(new Error("too long"));
    const { result } = renderHook(() => usePdfHighlights(book, document), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.saveNote(1, "x");
    });

    expect(saved).toBe(false);
    expect(result.current.highlights[0]?.note).toBe("");
    expect(result.current.error).toBe("too long");
  });

  it("ignores changes while another one is saving", async () => {
    backend.listHighlights.mockResolvedValue([highlight(1, 1)]);
    const removing = pending<undefined>();
    backend.removeHighlight.mockReturnValue(removing.promise);
    const { result } = renderHook(() => usePdfHighlights(book, document), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => void result.current.remove(1));
    let removedAgain: boolean | undefined;
    let savedSelection: boolean | undefined;
    let noteSaved: boolean | undefined;
    await act(async () => {
      removedAgain = await result.current.remove(1);
      savedSelection = await result.current.saveSelection([], "yellow");
      await result.current.recolor(1, "pink");
      noteSaved = await result.current.saveNote(1, "note");
    });
    await act(async () => removing.resolve(undefined));

    expect(noteSaved).toBe(false);
    expect(backend.changeHighlightNote).not.toHaveBeenCalled();
    expect(removedAgain).toBe(false);
    expect(savedSelection).toBe(false);
    expect(backend.removeHighlight).toHaveBeenCalledOnce();
    expect(backend.changeHighlightColor).not.toHaveBeenCalled();
    expect(result.current.highlights).toEqual([]);
  });
});
