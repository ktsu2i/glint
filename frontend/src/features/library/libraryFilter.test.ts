import { describe, expect, it } from "vite-plus/test";
import type { BookSummary } from "../../shared/api/books";
import {
  collectionFilter,
  countBooks,
  filterBooks,
  filteredCollection,
  isCollectionFilter,
  matchesFilter,
} from "./libraryFilter";

const base: BookSummary = {
  id: "book",
  title: "Book",
  fileName: "book.pdf",
  size: 1,
  pageCount: 10,
  lastPage: 4,
  importedAt: "2026-06-20T00:00:00Z",
  lastOpenedAt: "2026-06-21T00:00:00Z",
  coverUrl: "",
  coverStatus: "ready",
  available: true,
};

const reading = base;
const unread = { ...base, id: "unread", lastOpenedAt: "" };
const finished = { ...base, id: "finished", lastPage: 10 };
const epub = { ...base, id: "epub", format: "epub" as const };
const uncounted = { ...base, id: "uncounted", pageCount: 0, lastPage: 7 };

describe("libraryFilter", () => {
  it("sorts books into unread, reading, and finished", () => {
    expect(matchesFilter(unread, "unread")).toBe(true);
    expect(matchesFilter(reading, "reading")).toBe(true);
    expect(matchesFilter(finished, "finished")).toBe(true);
    expect(matchesFilter(finished, "reading")).toBe(false);
    // Without a page count the book cannot be finished yet.
    expect(matchesFilter(uncounted, "reading")).toBe(true);
  });

  it("filters by format, treating a book without one as a PDF", () => {
    const books = [reading, epub, { ...base, id: "pdf", format: "pdf" as const }];
    expect(filterBooks(books, "pdf").map((book) => book.id)).toEqual(["book", "pdf"]);
    expect(filterBooks(books, "epub").map((book) => book.id)).toEqual(["epub"]);
  });

  it("keeps every book for all and counts the matches", () => {
    const books = [reading, unread, finished, epub];
    expect(filterBooks(books, "all")).toEqual(books);
    expect(countBooks(books, "reading")).toBe(2);
    expect(countBooks(books, "unread")).toBe(1);
  });

  it("filters by a collection, and matches nothing for a collection that is gone", () => {
    const work = { id: 3, name: "Work", bookIds: ["epub", "unread"] };
    const books = [reading, unread, epub];
    const filter = collectionFilter(3);
    expect(isCollectionFilter(filter)).toBe(true);
    expect(isCollectionFilter("all")).toBe(false);
    expect(filteredCollection(filter, [work])).toBe(work);
    expect(filteredCollection("all", [work])).toBeNull();
    expect(filterBooks(books, filter, [work]).map((book) => book.id)).toEqual(["unread", "epub"]);
    expect(countBooks(books, collectionFilter(4), [work])).toBe(0);
    expect(matchesFilter(reading, filter)).toBe(false);
  });
});
