import type { BookSummary } from "../../shared/api/books";
import type { Collection } from "./api";
import { readingProgress } from "./librarySort";

export const libraryStatusFilters = ["all", "reading", "unread", "finished"] as const;
export const libraryFormatFilters = ["pdf", "epub"] as const;

type CollectionFilter = `collection:${number}`;

export type LibraryFilter =
  | (typeof libraryStatusFilters)[number]
  | (typeof libraryFormatFilters)[number]
  | CollectionFilter;

type ReadingStatus = "unread" | "reading" | "finished";

export function collectionFilter(id: number): CollectionFilter {
  return `collection:${id}`;
}

export function isCollectionFilter(filter: LibraryFilter): filter is CollectionFilter {
  return filter.startsWith("collection:");
}

/** The collection a filter shows, or null for the other filters. */
export function filteredCollection(
  filter: LibraryFilter,
  collections: readonly Collection[],
): Collection | null {
  return collections.find((collection) => collectionFilter(collection.id) === filter) ?? null;
}

function readingStatus(book: BookSummary): ReadingStatus {
  if (!book.lastOpenedAt) {
    return "unread";
  }
  return readingProgress(book) >= 100 ? "finished" : "reading";
}

export function matchesFilter(
  book: BookSummary,
  filter: LibraryFilter,
  collections: readonly Collection[] = [],
): boolean {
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
    default:
      return filteredCollection(filter, collections)?.bookIds.includes(book.id) ?? false;
  }
}

export function filterBooks(
  books: readonly BookSummary[],
  filter: LibraryFilter,
  collections: readonly Collection[] = [],
): BookSummary[] {
  return books.filter((book) => matchesFilter(book, filter, collections));
}

export function countBooks(
  books: readonly BookSummary[],
  filter: LibraryFilter,
  collections: readonly Collection[] = [],
): number {
  return filterBooks(books, filter, collections).length;
}
