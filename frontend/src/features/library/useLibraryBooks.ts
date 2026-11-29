import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { listBooks } from "./api";
import { errorMessage } from "../../shared/i18n/error";

export function useLibraryBooks() {
  const { t } = useTranslation();
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      setBooks(await listBooks());
      setError("");
    } catch (reason) {
      setError(errorMessage(reason, t("error.loadLibrary")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- initial load. loading starts as true, and setState runs after the await.
    void refresh();
  }, [refresh]);

  const replaceBook = useCallback((updated: BookSummary) => {
    setBooks((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
  }, []);

  return { books, loading, error, setError, refresh, replaceBook };
}

export type LibraryBooks = ReturnType<typeof useLibraryBooks>;
