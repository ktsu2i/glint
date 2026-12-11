import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BookFile, BookSummary } from "../../shared/api/books";
import { addBooks, openBook, relinkBook, removeBook, renameBook } from "./api";
import type { LibraryBooks } from "./useLibraryBooks";
import { errorMessage } from "../../shared/i18n/error";

type LibraryActionOptions = {
  onOpen: (book: BookFile) => void;
  // Called with the books added together when several files were chosen,
  // which stay in the library instead of opening.
  onAdded: (books: BookFile[]) => void;
  onRenamed: (summary: BookSummary) => void;
};

export function useLibraryActions(
  library: LibraryBooks,
  { onOpen, onAdded, onRenamed }: LibraryActionOptions,
) {
  const { t } = useTranslation();
  const { refresh, setError, replaceBook } = library;
  const [busyBookId, setBusyBookId] = useState("");
  const [opening, setOpening] = useState(false);

  async function importBook() {
    setOpening(true);
    setError("");
    try {
      const { books, failures } = await addBooks();
      if (failures.length > 0) {
        setError(
          [
            t("error.addSomeBooks"),
            ...failures.map((failure) => `${failure.name}: ${failure.message}`),
          ].join(" "),
        );
      }
      const [only] = books;
      if (only && books.length === 1 && failures.length === 0) {
        onOpen(only);
      } else if (books.length > 0) {
        onAdded(books);
      }
      if (books.length > 0) {
        await refresh();
      }
    } catch (reason) {
      setError(errorMessage(reason, t("error.addBook")));
    } finally {
      setOpening(false);
    }
  }

  async function open(summary: BookSummary, pageNumber?: number) {
    if (!summary.available) {
      return;
    }
    setBusyBookId(summary.id);
    setError("");
    try {
      const opened = await openBook(summary.id);
      onOpen(
        pageNumber === undefined ? opened : { ...opened, initialPage: pageNumber, initialCfi: "" },
      );
      await refresh();
    } catch (reason) {
      setError(errorMessage(reason, t("error.openBook")));
      await refresh();
    } finally {
      setBusyBookId("");
    }
  }

  async function remove(summary: BookSummary) {
    setBusyBookId(summary.id);
    setError("");
    try {
      const removed = await removeBook(summary.id);
      if (removed) {
        await refresh();
      }
    } catch (reason) {
      setError(errorMessage(reason, t("error.removeBook")));
    } finally {
      setBusyBookId("");
    }
  }

  async function rename(summary: BookSummary, name: string) {
    setBusyBookId(summary.id);
    setError("");
    try {
      const renamed = await renameBook(summary.id, name);
      replaceBook(renamed);
      onRenamed(renamed);
    } catch (reason) {
      setError(errorMessage(reason, t("error.renameBook")));
    } finally {
      setBusyBookId("");
    }
  }

  async function relink(summary: BookSummary) {
    setBusyBookId(summary.id);
    setError("");
    try {
      const selected = await relinkBook(summary.id);
      if (selected.url) {
        onOpen(selected);
        await refresh();
      }
    } catch (reason) {
      setError(errorMessage(reason, t("error.relinkBook")));
    } finally {
      setBusyBookId("");
    }
  }

  return {
    busyBookId,
    opening,
    importBook,
    openBook: (summary: BookSummary) => open(summary),
    openBookAtPage: (summary: BookSummary, pageNumber: number) => open(summary, pageNumber),
    removeBook: remove,
    renameBook: rename,
    relinkBook: relink,
  };
}

export type LibraryActions = ReturnType<typeof useLibraryActions>;
