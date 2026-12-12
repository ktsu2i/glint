import type { BookSummary } from "../../shared/api/books";
import type { Collection } from "./api";
import { readingProgress } from "./librarySort";

export const libraryStatusFilters = ["all", "reading", "unread", "finished"] as const;
export const libraryFormatFilters = ["all", "pdf", "epub"] as const;

type LibraryStatusFilter = (typeof libraryStatusFilters)[number];
type LibraryFormatFilter = (typeof libraryFormatFilters)[number];

/** How the books on a shelf are narrowed down, by reading status and by format. */
export type LibraryFilter = {
  status: LibraryStatusFilter;
  format: LibraryFormatFilter;
};

export const noLibraryFilter: LibraryFilter = { status: "all", format: "all" };

type CollectionShelf = `collection:${number}`;

/** Where the books come from: the whole library or one of the reader's collections. */
export type LibraryShelf = "all" | CollectionShelf;

type ReadingStatus = "unread" | "reading" | "finished";

export function collectionShelf(id: number): CollectionShelf {
  return `collection:${id}`;
}

/** The collection a shelf shows, or null for the whole library. */
export function shelfCollection(
  shelf: LibraryShelf,
  collections: readonly Collection[],
): Collection | null {
  return collections.find((collection) => collectionShelf(collection.id) === shelf) ?? null;
}

/** The books on a shelf; a collection that is gone holds none. */
export function shelfBooks(
  books: readonly BookSummary[],
  shelf: LibraryShelf,
  collections: readonly Collection[] = [],
): BookSummary[] {
  if (shelf === "all") {
    return [...books];
  }
  const bookIds = shelfCollection(shelf, collections)?.bookIds ?? [];
  return books.filter((book) => bookIds.includes(book.id));
}

function readingStatus(book: BookSummary): ReadingStatus {
  if (!book.lastOpenedAt) {
    return "unread";
  }
  return readingProgress(book) >= 100 ? "finished" : "reading";
}

function matchesFormat(book: BookSummary, format: LibraryFormatFilter): boolean {
  switch (format) {
    case "all":
      return true;
    case "pdf":
      return book.format !== "epub";
    case "epub":
      return book.format === "epub";
  }
}

export function matchesFilter(book: BookSummary, filter: LibraryFilter): boolean {
  return (
    (filter.status === "all" || readingStatus(book) === filter.status) &&
    matchesFormat(book, filter.format)
  );
}

export function filterBooks(books: readonly BookSummary[], filter: LibraryFilter): BookSummary[] {
  return books.filter((book) => matchesFilter(book, filter));
}

export function countBooks(books: readonly BookSummary[], filter: LibraryFilter): number {
  return filterBooks(books, filter).length;
}

export function isFiltered(filter: LibraryFilter): boolean {
  return filter.status !== "all" || filter.format !== "all";
}
