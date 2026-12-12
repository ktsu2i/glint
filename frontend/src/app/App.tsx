import { lazy, Suspense, useCallback, useState } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import {
  noLibraryFilter,
  type LibraryFilter,
  type LibraryShelf,
} from "../features/library/libraryFilter";
import { LibraryScreen } from "../features/library/LibraryScreen";
import { useLibrarySortOrder } from "../features/library/librarySort";
import { useBookIndexing, useCoverGeneration } from "../features/library/useBookPreparation";
import { useLibraryActions } from "../features/library/useLibraryActions";
import { useLibraryBooks } from "../features/library/useLibraryBooks";
import { useLibraryCollections } from "../features/library/useLibraryCollections";
import { useLibrarySearch } from "../features/library/useLibrarySearch";
import {
  loadReaderPreferences,
  type ReaderPreferences,
} from "../features/reader/common/readerPreferences";
import { useReadingPosition } from "../features/reader/useReadingPosition";
import type { BookFile, BookSummary } from "../shared/api/books";
import { I18nProvider } from "../shared/i18n/i18n";
import { useAppTheme } from "./useAppTheme";

// The readers, and PDF.js and foliate-js behind them, load when a book is
// first opened so the library starts without them.
const EpubReader = lazy(async () => ({
  default: (await import("../features/reader/epub/EpubReader")).EpubReader,
}));
const PdfReader = lazy(async () => ({
  default: (await import("../features/reader/pdf/PdfReader")).PdfReader,
}));

type View = "library" | "search" | "reader";

function AppContent() {
  const [view, setView] = useState<View>("library");
  const [book, setBook] = useState<BookFile | null>(null);
  const [readerPreferences, setReaderPreferences] = useState<Promise<ReaderPreferences> | null>(
    null,
  );
  useAppTheme();

  const library = useLibraryBooks();
  const collections = useLibraryCollections(library.setError);
  const sort = useLibrarySortOrder();
  // Kept here so the shelf, the filter, and the sidebar survive a trip to the reader and back.
  const shelf = useState<LibraryShelf>("all");
  const filter = useState<LibraryFilter>(noLibraryFilter);
  const sidebar = useState(true);
  const search = useLibrarySearch(view === "search");
  const position = useReadingPosition(book);
  const { refresh } = library;

  const ensureCover = useCoverGeneration(refresh);
  const ensureBookIndexed = useBookIndexing(
    useCallback(
      (bookId: string, result: { persistedCount: number; pageCount: number }) => {
        setBook((current) =>
          current?.id === bookId
            ? {
                ...current,
                indexedPageCount: result.persistedCount,
                nextSegment: result.pageCount + 1,
              }
            : current,
        );
        void refresh();
      },
      [refresh],
    ),
  );

  const { reset: resetPosition } = position;
  const showReader = useCallback(
    (selected: BookFile) => {
      resetPosition();
      setBook(selected);
      // The reader waits for its settings, so loading starts with the book.
      setReaderPreferences(loadReaderPreferences());
      setView("reader");
      if (selected.format !== "epub") {
        void ensureCover(selected);
      }
      void ensureBookIndexed(selected);
    },
    [ensureCover, ensureBookIndexed, resetPosition],
  );

  // Books added together stay in the library, so their covers and search
  // indexes are prepared one book at a time in the background.
  const prepareAddedBooks = useCallback(
    (added: BookFile[]) => {
      const prepare = async () => {
        for (const addedBook of added) {
          if (addedBook.format !== "epub") {
            // oxlint-disable-next-line eslint/no-await-in-loop -- render one cover at a time.
            await ensureCover(addedBook);
          }
        }
        for (const addedBook of added) {
          // oxlint-disable-next-line eslint/no-await-in-loop -- index one book at a time.
          await ensureBookIndexed(addedBook);
        }
      };
      void prepare();
    },
    [ensureCover, ensureBookIndexed],
  );

  const actions = useLibraryActions(library, {
    onOpen: showReader,
    onAdded: prepareAddedBooks,
    onRenamed: (renamed: BookSummary) =>
      setBook((current) =>
        current?.id === renamed.id ? { ...current, title: renamed.title } : current,
      ),
  });

  const showLibrary = useCallback(() => {
    setView("library");
    void refresh();
  }, [refresh]);

  const openSearch = useCallback(() => setView("search"), []);

  const { clear: clearSearch } = search;
  const closeSearch = useCallback(() => {
    clearSearch();
    setView("library");
  }, [clearSearch]);

  return (
    <Tooltip.Provider delay={500} closeDelay={80}>
      <main className="app-shell">
        {view === "reader" && book && readerPreferences ? (
          <div className="workspace">
            <Suspense fallback={null}>
              {book.format === "epub" ? (
                <EpubReader
                  key={`${book.id}:${book.initialPage}`}
                  book={book}
                  initialSection={book.initialPage}
                  onPageChange={position.save}
                  onBack={showLibrary}
                  preferences={readerPreferences}
                />
              ) : (
                <PdfReader
                  key={`${book.id}:${book.url}:${book.initialPage}`}
                  book={book}
                  initialPage={book.initialPage}
                  onPageChange={position.save}
                  onBack={showLibrary}
                  preferences={readerPreferences}
                />
              )}
            </Suspense>
          </div>
        ) : (
          <LibraryScreen
            mode={view === "search" ? "search" : "shelf"}
            library={library}
            collections={collections}
            search={search}
            actions={actions}
            sort={sort}
            shelf={shelf}
            filter={filter}
            sidebar={sidebar}
            onOpenSearch={openSearch}
            onCloseSearch={closeSearch}
          />
        )}
      </main>
    </Tooltip.Provider>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  );
}
