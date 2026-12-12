import { describe, expect, it } from "vite-plus/test";
import type { BookSummary } from "../../shared/api/books";
import {
  collectionShelf,
  countBooks,
  filterBooks,
  isFiltered,
  matchesFilter,
  noLibraryFilter,
  shelfBooks,
  shelfCollection,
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

function status(value: "reading" | "unread" | "finished") {
  return { ...noLibraryFilter, status: value };
}

function format(value: "pdf" | "epub") {
  return { ...noLibraryFilter, format: value };
}

describe("libraryFilter", () => {
  it("sorts books into unread, reading, and finished", () => {
    expect(matchesFilter(unread, status("unread"))).toBe(true);
    expect(matchesFilter(reading, status("reading"))).toBe(true);
    expect(matchesFilter(finished, status("finished"))).toBe(true);
    expect(matchesFilter(finished, status("reading"))).toBe(false);
    // Without a page count the book cannot be finished yet.
    expect(matchesFilter(uncounted, status("reading"))).toBe(true);
  });

  it("filters by format, treating a book without one as a PDF", () => {
    const books = [reading, epub, { ...base, id: "pdf", format: "pdf" as const }];
    expect(filterBooks(books, format("pdf")).map((book) => book.id)).toEqual(["book", "pdf"]);
    expect(filterBooks(books, format("epub")).map((book) => book.id)).toEqual(["epub"]);
  });

  it("combines the status and the format", () => {
    const unreadEpub = { ...epub, id: "unread-epub", lastOpenedAt: "" };
    const books = [reading, unread, epub, unreadEpub];
    const filter = { status: "unread" as const, format: "epub" as const };
    expect(filterBooks(books, filter).map((book) => book.id)).toEqual(["unread-epub"]);
    expect(isFiltered(filter)).toBe(true);
    expect(isFiltered(format("pdf"))).toBe(true);
  });

  it("keeps every book without a filter and counts the matches", () => {
    const books = [reading, unread, finished, epub];
    expect(isFiltered(noLibraryFilter)).toBe(false);
    expect(filterBooks(books, noLibraryFilter)).toEqual(books);
    expect(countBooks(books, status("reading"))).toBe(2);
    expect(countBooks(books, status("unread"))).toBe(1);
  });

  it("shelves the whole library or a collection, and nothing for a collection that is gone", () => {
    const work = { id: 3, name: "Work", bookIds: ["epub", "unread"] };
    const books = [reading, unread, epub];
    const shelf = collectionShelf(3);
    expect(shelfCollection(shelf, [work])).toBe(work);
    expect(shelfCollection("all", [work])).toBeNull();
    expect(shelfBooks(books, "all")).toEqual(books);
    expect(shelfBooks(books, "all")).not.toBe(books);
    expect(shelfBooks(books, shelf, [work]).map((book) => book.id)).toEqual(["unread", "epub"]);
    expect(shelfBooks(books, collectionShelf(4), [work])).toEqual([]);
    expect(shelfBooks(books, shelf)).toEqual([]);
  });
});
