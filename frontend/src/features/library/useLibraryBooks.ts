import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { listBooks } from "./api";
import { errorMessage } from "../../shared/i18n/error";

export function useLibraryBooks() {
  const { t } = useTranslation();
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // A refresh clears only the error of a failed load, so an action's error
  // stays visible while the library refreshes after it.
  const loadError = useRef("");

  const refresh = useCallback(async () => {
    try {
      setBooks(await listBooks());
      const cleared = loadError.current;
      loadError.current = "";
      setError((current) => (current === cleared ? "" : current));
    } catch (reason) {
      loadError.current = errorMessage(reason, t("error.loadLibrary"));
      setError(loadError.current);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- initial load; setState runs after await.
    void refresh();
  }, [refresh]);

  const replaceBook = useCallback((updated: BookSummary) => {
    setBooks((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
  }, []);

  return { books, loading, error, setError, refresh, replaceBook };
}

export type LibraryBooks = ReturnType<typeof useLibraryBooks>;
