import type { BookSummary } from "../../shared/api/books";
import { readingProgress } from "./librarySort";

export const libraryStatusFilters = ["all", "reading", "unread", "finished"] as const;
export const libraryFormatFilters = ["pdf", "epub"] as const;

export type LibraryFilter =
  | (typeof libraryStatusFilters)[number]
  | (typeof libraryFormatFilters)[number];

type ReadingStatus = "unread" | "reading" | "finished";

function readingStatus(book: BookSummary): ReadingStatus {
  if (!book.lastOpenedAt) {
    return "unread";
  }
  return readingProgress(book) >= 100 ? "finished" : "reading";
}

export function matchesFilter(book: BookSummary, filter: LibraryFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "pdf":
      return book.format !== "epub";
    case "epub":
      return book.format === "epub";
    case "reading":
    case "unread":
    case "finished":
      return readingStatus(book) === filter;
  }
}

export function filterBooks(books: readonly BookSummary[], filter: LibraryFilter): BookSummary[] {
  return books.filter((book) => matchesFilter(book, filter));
}

export function countBooks(books: readonly BookSummary[], filter: LibraryFilter): number {
  return filterBooks(books, filter).length;
}
