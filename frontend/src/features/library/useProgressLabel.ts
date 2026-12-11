import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { readingProgress } from "./librarySort";

export function useProgressLabel(): (book: BookSummary) => string {
  const { t } = useTranslation();
  return useCallback(
    (book: BookSummary) => {
      if (!book.lastOpenedAt) {
        return t("library.neverOpened");
      }
      if (book.format === "epub") {
        return book.pageCount < 1
          ? t("library.startReading")
          : t("library.percentRead", { percent: Math.round(readingProgress(book)) });
      }
      if (book.pageCount < 1) {
        return book.lastPage > 1
          ? t("library.pagesUntil", { page: book.lastPage })
          : t("library.startReading");
      }
      return t("library.pageProgress", { current: book.lastPage, total: book.pageCount });
    },
    [t],
  );
}
