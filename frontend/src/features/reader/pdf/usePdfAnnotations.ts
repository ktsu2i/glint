import { useTranslation } from "react-i18next";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  addBookmark,
  addHighlight,
  changeHighlightColor,
  changeHighlightNote,
  listBookmarks,
  listHighlights,
  removeBookmark,
  removeHighlight,
  type HighlightColor,
  type PdfBookmark,
  type PdfHighlight,
} from "../api";
import type { BookFile } from "../../../shared/api/books";
import { useSavedList } from "../common/useSavedList";
import type { PageSelection } from "./highlights";
import { errorMessage } from "../../../shared/i18n/error";

async function loadPdfBookmarks(bookId: string): Promise<PdfBookmark[]> {
  return listBookmarks(bookId, "pdf");
}

async function loadSortedHighlights(bookId: string): Promise<PdfHighlight[]> {
  return sortHighlights(await listHighlights(bookId, "pdf"));
}

function sortHighlights(highlights: PdfHighlight[]): PdfHighlight[] {
  return highlights.toSorted((a, b) => a.location.page - b.location.page || a.id - b.id);
}

export function usePdfBookmarks(
  book: BookFile,
  document: PDFDocumentProxy | null,
  pageNumber: number,
) {
  const list = useSavedList(book.id, {
    load: loadPdfBookmarks,
    loadErrorKey: "error.loadBookmarks",
  });
  const { entries: bookmarks, setEntries: setBookmarks, change } = list;
  const numPages = document?.numPages ?? 0;
  const pageBookmarks =
    numPages > 0 ? bookmarks.filter((bookmark) => bookmark.location.page <= numPages) : bookmarks;
  const currentPageBookmarked = bookmarks.some((bookmark) => bookmark.location.page === pageNumber);

  async function remove(page: number) {
    const bookId = book.id;
    await change(async () => {
      await removeBookmark(bookId, { kind: "pdf", page });
      setBookmarks((current) => current.filter((entry) => entry.location.page !== page));
    }, "error.saveBookmark");
  }

  async function toggleCurrentPage() {
    if (!document || list.busy) {
      return;
    }
    if (currentPageBookmarked) {
      await remove(pageNumber);
      return;
    }
    const bookId = book.id;
    const pageCount = document.numPages;
    await change(async () => {
      const saved = await addBookmark(bookId, { kind: "pdf", page: pageNumber }, pageCount);
      setBookmarks((current) =>
        [...current, saved].toSorted((a, b) => a.location.page - b.location.page),
      );
    }, "error.saveBookmark");
  }

  return {
    pageBookmarks,
    loaded: list.loaded,
    busy: list.busy,
    error: list.error,
    currentPageBookmarked,
    toggleCurrentPage,
    remove,
  };
}

export function usePdfHighlights(book: BookFile, document: PDFDocumentProxy | null) {
  const { t } = useTranslation();
  const list = useSavedList(book.id, {
    load: loadSortedHighlights,
    loadErrorKey: "error.loadHighlights",
  });
  const { entries: highlights, setEntries: setHighlights, busy, setBusy, setError, change } = list;
  const numPages = document?.numPages ?? 0;
  const pageHighlights =
    numPages > 0
      ? highlights.filter((highlight) => highlight.location.page <= numPages)
      : highlights;

  async function saveSelection(parts: PageSelection[], color: HighlightColor): Promise<boolean> {
    if (!document || busy) {
      return false;
    }
    const bookId = book.id;
    const pageCount = document.numPages;
    setBusy(true);
    setError("");
    const results = await Promise.allSettled(
      parts.map((part) =>
        addHighlight(bookId, {
          location: { kind: "pdf", page: part.pageNumber, rects: part.rects },
          pageCount,
          color,
          text: part.text,
        }),
      ),
    );
    const saved = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const failure = results.find((result) => result.status === "rejected");
    setHighlights((current) => sortHighlights([...current, ...saved]));
    if (failure) {
      const reason: unknown = failure.reason;
      setError(errorMessage(reason, t("error.saveHighlight")));
    }
    setBusy(false);
    return !failure;
  }

  async function recolor(id: number, color: HighlightColor) {
    if (busy) {
      return;
    }
    const bookId = book.id;
    await change(async () => {
      const changed = await changeHighlightColor(bookId, id, color);
      setHighlights((current) =>
        current.map((highlight) =>
          highlight.id === id ? { ...highlight, color: changed } : highlight,
        ),
      );
    }, "error.saveHighlight");
  }

  async function saveNote(id: number, note: string): Promise<boolean> {
    if (busy) {
      return false;
    }
    const bookId = book.id;
    return change(async () => {
      const saved = await changeHighlightNote(bookId, id, note);
      setHighlights((current) =>
        current.map((highlight) =>
          highlight.id === id ? { ...highlight, note: saved } : highlight,
        ),
      );
    }, "error.saveHighlight");
  }

  async function remove(id: number): Promise<boolean> {
    if (busy) {
      return false;
    }
    const bookId = book.id;
    return change(async () => {
      await removeHighlight(bookId, id);
      setHighlights((current) => current.filter((highlight) => highlight.id !== id));
    }, "error.saveHighlight");
  }

  return {
    highlights,
    pageHighlights,
    loaded: list.loaded,
    busy,
    error: list.error,
    saveSelection,
    recolor,
    saveNote,
    remove,
  };
}
