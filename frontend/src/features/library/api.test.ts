import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const bindings = vi.hoisted(() => ({
  addBooks: vi.fn(),
  listBooks: vi.fn(),
  markBookCoverFailed: vi.fn(),
  openBook: vi.fn(),
  pendingIndexBooks: vi.fn(),
  relinkBook: vi.fn(),
  removeBook: vi.fn(),
  renameBook: vi.fn(),
  saveBookCover: vi.fn(),
  saveBookSegments: vi.fn(),
  searchLibrary: vi.fn(),
  getLibrarySettings: vi.fn(),
  saveLibrarySettings: vi.fn(),
  listCollections: vi.fn(),
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  removeCollection: vi.fn(),
  addBookToCollection: vi.fn(),
  removeBookFromCollection: vi.fn(),
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/booksservice", () => ({
  AddBooks: bindings.addBooks,
  ListBooks: bindings.listBooks,
  MarkBookCoverFailed: bindings.markBookCoverFailed,
  OpenBook: bindings.openBook,
  PendingIndexBooks: bindings.pendingIndexBooks,
  RelinkBook: bindings.relinkBook,
  RemoveBook: bindings.removeBook,
  RenameBook: bindings.renameBook,
  SaveBookCover: bindings.saveBookCover,
  SaveBookSegments: bindings.saveBookSegments,
  SearchLibrary: bindings.searchLibrary,
  ListCollections: bindings.listCollections,
  CreateCollection: bindings.createCollection,
  RenameCollection: bindings.renameCollection,
  RemoveCollection: bindings.removeCollection,
  AddBookToCollection: bindings.addBookToCollection,
  RemoveBookFromCollection: bindings.removeBookFromCollection,
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice", () => ({
  GetLibrarySettings: bindings.getLibrarySettings,
  SaveLibrarySettings: bindings.saveLibrarySettings,
}));

import {
  addBookToCollection,
  addBooks,
  createCollection,
  listCollections,
  removeBookFromCollection,
  removeCollection,
  renameCollection,
  getLibrarySettings,
  listBooks,
  markBookCoverFailed,
  openBook,
  pendingIndexBooks,
  relinkBook,
  removeBook,
  renameBook,
  saveBookCover,
  saveBookSegments,
  saveLibrarySettings,
  searchLibrary,
} from "./api";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("library api", () => {
  it("delegates collections and treats missing lists as empty", async () => {
    bindings.listCollections.mockResolvedValueOnce(null);
    await expect(listCollections()).resolves.toEqual([]);
    bindings.listCollections.mockResolvedValueOnce([
      { id: 1, name: "Work", bookIds: null },
      { id: 2, name: "Later", bookIds: ["book-1"] },
    ]);
    await expect(listCollections()).resolves.toEqual([
      { id: 1, name: "Work", bookIds: [] },
      { id: 2, name: "Later", bookIds: ["book-1"] },
    ]);
    bindings.createCollection.mockResolvedValueOnce({ id: 3, name: "New", bookIds: null });
    await expect(createCollection("New")).resolves.toEqual({ id: 3, name: "New", bookIds: [] });
    bindings.createCollection.mockResolvedValueOnce({ id: 4, name: "Full", bookIds: ["b"] });
    await expect(createCollection("Full")).resolves.toEqual({
      id: 4,
      name: "Full",
      bookIds: ["b"],
    });
    bindings.removeCollection.mockResolvedValue(true);
    await expect(removeCollection(1)).resolves.toBe(true);

    await renameCollection(1, "Projects");
    await addBookToCollection(1, "book-1");
    await removeBookFromCollection(1, "book-1");
    expect(bindings.renameCollection).toHaveBeenCalledWith(1, "Projects");
    expect(bindings.addBookToCollection).toHaveBeenCalledWith(1, "book-1");
    expect(bindings.removeBookFromCollection).toHaveBeenCalledWith(1, "book-1");
  });

  it("treats a missing list of books to index as empty", async () => {
    bindings.pendingIndexBooks.mockResolvedValue(null);

    await expect(pendingIndexBooks()).resolves.toEqual([]);
  });

  it("delegates book file selection to Wails bindings", async () => {
    const book = {
      id: "book-1",
      title: "Book",
      name: "book.pdf",
      url: "/book/1",
      size: 42,
      initialPage: 1,
      coverStatus: "ready",
    };
    const failure = { name: "notes.txt", message: "Glint can only import PDF or EPUB files." };
    bindings.addBooks.mockResolvedValue({ books: [book], failures: [failure] });

    await expect(addBooks()).resolves.toEqual({ books: [book], failures: [failure] });
  });

  it("treats missing added books and failures as empty", async () => {
    bindings.addBooks.mockResolvedValue({ books: null, failures: null });

    await expect(addBooks()).resolves.toEqual({ books: [], failures: [] });
  });

  it("delegates library persistence operations", async () => {
    const summaries = [{ id: "book-1" }];
    const book = { id: "book-1", url: "/book/1" };
    bindings.listBooks.mockResolvedValue(summaries);
    bindings.openBook.mockResolvedValue(book);
    bindings.relinkBook.mockResolvedValue(book);
    bindings.removeBook.mockResolvedValue(true);
    bindings.renameBook.mockResolvedValue({ ...summaries[0], title: "Renamed" });
    bindings.saveBookSegments.mockResolvedValue(2);
    const pending = [{ id: "book-1", url: "/book/1", nextSegment: 3, total: 10 }];
    bindings.pendingIndexBooks.mockResolvedValue(pending);
    const libraryHit = {
      book: { id: "book-1", title: "Book", coverUrl: "/cover/1", available: true },
      totalMatches: 3,
      pages: [{ pageNumber: 7, excerpt: "library hit", matchCount: 2 }],
    };
    bindings.searchLibrary.mockResolvedValue([libraryHit]);

    await expect(listBooks()).resolves.toEqual(summaries);
    await expect(openBook("book-1")).resolves.toEqual(book);
    await expect(relinkBook("book-1")).resolves.toEqual(book);
    await expect(removeBook("book-1")).resolves.toBe(true);
    await expect(renameBook("book-1", "Renamed")).resolves.toEqual({
      ...summaries[0],
      title: "Renamed",
    });
    await expect(
      saveBookSegments(
        "book-1",
        [
          {
            ordinal: 1,
            location: "page:1",
            headingPath: "1章",
            text: "page text",
          },
        ],
        10,
      ),
    ).resolves.toBe(2);
    await expect(searchLibrary("page")).resolves.toEqual([libraryHit]);
    await expect(pendingIndexBooks()).resolves.toEqual(pending);
    await saveBookCover("book-1", "data:image/png;base64,cover");
    await markBookCoverFailed("book-1");

    expect(bindings.saveBookSegments).toHaveBeenCalledWith(
      "book-1",
      [
        {
          ordinal: 1,
          location: "page:1",
          headingPath: "1章",
          text: "page text",
        },
      ],
      10,
    );
    expect(bindings.searchLibrary).toHaveBeenCalledWith("page");
    expect(bindings.renameBook).toHaveBeenCalledWith("book-1", "Renamed");
    expect(bindings.saveBookCover).toHaveBeenCalledWith("book-1", "data:image/png;base64,cover");
    expect(bindings.markBookCoverFailed).toHaveBeenCalledWith("book-1");
  });

  it("passes the library settings through", async () => {
    const library = { sortOrder: "title" };
    bindings.getLibrarySettings.mockResolvedValue(library);
    bindings.saveLibrarySettings.mockResolvedValue(library);

    await expect(getLibrarySettings()).resolves.toEqual(library);
    await expect(saveLibrarySettings(library)).resolves.toEqual(library);
    expect(bindings.saveLibrarySettings).toHaveBeenCalledWith(library);
  });
});
