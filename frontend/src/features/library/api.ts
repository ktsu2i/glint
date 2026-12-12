import {
  AddBooks,
  AddBookToCollection,
  CreateCollection,
  ListBooks,
  ListCollections,
  MarkBookCoverFailed,
  OpenBook,
  PendingIndexBooks,
  RelinkBook,
  RemoveBook,
  RemoveBookFromCollection,
  RemoveCollection,
  RenameBook,
  RenameCollection,
  SaveBookCover,
  SaveBookSegments,
  SearchLibrary,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/booksservice";
import {
  GetLibrarySettings,
  SaveLibrarySettings,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import type { BookFile, BookSearchResult, BookSummary } from "../../shared/api/books";

export type BookSegmentInput = {
  ordinal: number;
  location: string;
  headingPath: string;
  text: string;
};

type IndexTarget = {
  id: string;
  url: string;
  nextSegment: number;
  total: number;
};

export type LibrarySearchHit = {
  book: BookSummary;
  totalMatches: number;
  pages: BookSearchResult[];
};

type BookAddFailure = {
  name: string;
  message: string;
};

export type AddedBooks = {
  books: BookFile[];
  failures: BookAddFailure[];
};

export type Collection = {
  id: number;
  name: string;
  bookIds: string[];
};

type LibrarySettings = {
  sortOrder: string;
};

export async function addBooks(): Promise<AddedBooks> {
  const added = await AddBooks();
  return {
    books: (added.books ?? []) as BookFile[],
    failures: added.failures ?? [],
  };
}

export async function listBooks(): Promise<BookSummary[]> {
  return (await ListBooks()) as BookSummary[];
}

export async function openBook(bookId: string): Promise<BookFile> {
  return (await OpenBook(bookId)) as BookFile;
}

export async function relinkBook(bookId: string): Promise<BookFile> {
  return (await RelinkBook(bookId)) as BookFile;
}

export async function removeBook(bookId: string): Promise<boolean> {
  return RemoveBook(bookId);
}

export async function renameBook(bookId: string, name: string): Promise<BookSummary> {
  return (await RenameBook(bookId, name)) as BookSummary;
}

export async function saveBookSegments(
  bookId: string,
  segments: BookSegmentInput[],
  total: number,
): Promise<number> {
  return SaveBookSegments(bookId, segments, total);
}

export async function pendingIndexBooks(): Promise<IndexTarget[]> {
  return (await PendingIndexBooks()) ?? [];
}

export async function searchLibrary(query: string): Promise<LibrarySearchHit[]> {
  return (await SearchLibrary(query)) as LibrarySearchHit[];
}

export async function saveBookCover(bookId: string, dataUrl: string): Promise<void> {
  await SaveBookCover(bookId, dataUrl);
}

export async function markBookCoverFailed(bookId: string): Promise<void> {
  await MarkBookCoverFailed(bookId);
}

export async function getLibrarySettings(): Promise<LibrarySettings> {
  return GetLibrarySettings();
}

export async function saveLibrarySettings(settings: LibrarySettings): Promise<LibrarySettings> {
  return SaveLibrarySettings(settings);
}

export async function listCollections(): Promise<Collection[]> {
  return ((await ListCollections()) ?? []).map(({ id, name, bookIds }) => ({
    id,
    name,
    bookIds: bookIds ?? [],
  }));
}

export async function createCollection(name: string): Promise<Collection> {
  const created = await CreateCollection(name);
  return { ...created, bookIds: created.bookIds ?? [] };
}

export async function renameCollection(id: number, name: string): Promise<void> {
  await RenameCollection(id, name);
}

export async function removeCollection(id: number): Promise<boolean> {
  return RemoveCollection(id);
}

export async function addBookToCollection(id: number, bookId: string): Promise<void> {
  await AddBookToCollection(id, bookId);
}

export async function removeBookFromCollection(id: number, bookId: string): Promise<void> {
  await RemoveBookFromCollection(id, bookId);
}
