import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { createLoadedStore, useLoadedStore } from "../../shared/lib/loadedStore";
import { listBooks } from "./api";
import { errorMessage } from "../../shared/i18n/error";

const booksStore = createLoadedStore<BookSummary[]>({ initial: [], load: listBooks });

export function useLibraryBooks() {
  const { t } = useTranslation();
  const { value: books, loading, loadFailure } = useLoadedStore(booksStore);
  // An action's error stays visible while the library refreshes after it; a refresh clears
  // only the error of a failed load.
  const [actionError, setError] = useState("");
  const error =
    actionError ||
    (loadFailure === undefined ? "" : errorMessage(loadFailure, t("error.loadLibrary")));

  const replaceBook = useCallback((updated: BookSummary) => {
    booksStore.set(
      booksStore.getSnapshot().value.map((entry) => (entry.id === updated.id ? updated : entry)),
    );
  }, []);

  return { books, loading, error, setError, refresh: booksStore.reload, replaceBook };
}

export type LibraryBooks = ReturnType<typeof useLibraryBooks>;
