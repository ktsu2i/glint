import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Library } from "./Library";
import { LibraryCollections } from "./LibraryCollections";
import { LibrarySearchField, LibrarySearchResults } from "./LibrarySearch";
import {
  collectionShelf,
  filterBooks,
  shelfBooks as booksOnShelf,
  shelfCollection,
  type LibraryFilter,
  type LibraryShelf,
} from "./libraryFilter";
import { LibrarySidebar } from "./LibrarySidebar";
import { LibraryTopBar } from "./LibraryTopBar";
import { sortBooks, type useLibrarySortOrder } from "./librarySort";
import type { LibraryActions } from "./useLibraryActions";
import type { LibraryBooks } from "./useLibraryBooks";
import type { LibraryCollections as Collections } from "./useLibraryCollections";
import type { LibrarySearch } from "./useLibrarySearch";
import "./library.css";

type LibraryScreenProps = {
  mode: "shelf" | "search";
  library: LibraryBooks;
  collections: Collections;
  search: LibrarySearch;
  actions: LibraryActions;
  sort: ReturnType<typeof useLibrarySortOrder>;
  shelf: [LibraryShelf, (shelf: LibraryShelf) => void];
  filter: [LibraryFilter, (filter: LibraryFilter) => void];
  sidebar: [boolean, (open: boolean) => void];
  onOpenSearch: () => void;
  onCloseSearch: () => void;
};

export function LibraryScreen({
  mode,
  library,
  collections,
  search,
  actions,
  sort: [sortOrder, setSortOrder],
  shelf: [shelf, setShelf],
  filter: [filter, setFilter],
  sidebar: [sidebarOpen, setSidebarOpen],
  onOpenSearch,
  onCloseSearch,
}: LibraryScreenProps) {
  const { t, i18n } = useTranslation();
  const shelfBooks = useMemo(
    () => booksOnShelf(library.books, shelf, collections.collections),
    [library.books, shelf, collections.collections],
  );
  const shownBooks = useMemo(
    () => sortBooks(filterBooks(shelfBooks, filter), sortOrder, i18n.language),
    [shelfBooks, filter, sortOrder, i18n.language],
  );
  const shownCollection = shelfCollection(shelf, collections.collections);
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);
  const [creatingCollection, setCreatingCollection] = useState(false);

  const searching = mode === "search";

  // The search field lives in the sidebar, so opening the search shows it.
  const openSearch = useCallback(() => {
    setSidebarOpen(true);
    onOpenSearch();
    setSearchFocusSignal((current) => current + 1);
  }, [onOpenSearch, setSidebarOpen]);

  // Hiding the sidebar also leaves the search and drops a new collection's name,
  // whose fields go with it.
  const toggleSidebar = useCallback(() => {
    if (sidebarOpen && searching) {
      onCloseSearch();
    }
    if (sidebarOpen) {
      setCreatingCollection(false);
    }
    setSidebarOpen(!sidebarOpen);
  }, [sidebarOpen, searching, onCloseSearch, setSidebarOpen]);

  useEffect(() => {
    function openLibrarySearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        openSearch();
      }
    }
    window.addEventListener("keydown", openLibrarySearch);
    return () => window.removeEventListener("keydown", openLibrarySearch);
  }, [openSearch]);

  useEffect(() => {
    function toggleSidebarFromShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    }
    window.addEventListener("keydown", toggleSidebarFromShortcut);
    return () => window.removeEventListener("keydown", toggleSidebarFromShortcut);
  }, [toggleSidebar]);

  // The collections live in the sidebar, so naming a new one shows it.
  useEffect(() => {
    function createCollectionFromShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "n") {
        return;
      }
      event.preventDefault();
      setSidebarOpen(true);
      setCreatingCollection(true);
    }
    window.addEventListener("keydown", createCollectionFromShortcut);
    return () => window.removeEventListener("keydown", createCollectionFromShortcut);
  }, [setSidebarOpen]);

  const { importBook, opening } = actions;
  useEffect(() => {
    function importFromShortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "o") {
        return;
      }
      event.preventDefault();
      if (!opening) {
        void importBook();
      }
    }
    window.addEventListener("keydown", importFromShortcut);
    return () => window.removeEventListener("keydown", importFromShortcut);
  }, [importBook, opening]);

  useEffect(() => {
    if (mode !== "search") {
      return;
    }
    function closeLibrarySearch(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) {
        return;
      }
      event.preventDefault();
      onCloseSearch();
    }
    window.addEventListener("keydown", closeLibrarySearch);
    return () => window.removeEventListener("keydown", closeLibrarySearch);
  }, [mode, onCloseSearch]);

  const changeShelf = (next: LibraryShelf) => {
    setShelf(next);
    if (searching) {
      onCloseSearch();
    }
  };

  const removeCollection = async (id: number) => {
    const removed = await collections.remove(id);
    if (removed && shelf === collectionShelf(id)) {
      setShelf("all");
    }
    return removed;
  };

  let title = t("librarySearch.title");
  if (!searching) {
    title =
      shelf === "all" ? t("libraryShelf.all") : (shownCollection?.name ?? t("collections.heading"));
  }

  return (
    <div className="library-screen ambient" data-sidebar={sidebarOpen ? "shown" : "hidden"}>
      {sidebarOpen && (
        <LibrarySidebar
          books={library.books}
          shelf={shelf}
          search={
            searching ? (
              <LibrarySearchField
                key={searchFocusSignal}
                searchInput={search.input}
                searchStatus={search.status}
                resultCount={search.results.length}
                onSearchInputChange={search.changeInput}
                onSearchSubmit={search.submit}
                onClose={onCloseSearch}
              />
            ) : null
          }
          collections={
            <LibraryCollections
              books={library.books}
              collections={collections.collections}
              shelf={shelf}
              creating={creatingCollection}
              onCreatingChange={setCreatingCollection}
              onShelfChange={changeShelf}
              onCreate={collections.create}
              onRename={collections.rename}
              onRemove={removeCollection}
              onAddBook={collections.addBook}
            />
          }
          busyBookId={actions.busyBookId}
          onShelfChange={changeShelf}
          onSearch={openSearch}
          onOpen={actions.openBook}
        />
      )}
      <LibraryTopBar
        title={title}
        count={searching || library.loading ? null : shownBooks.length}
        opening={actions.opening}
        sortOrder={searching ? null : sortOrder}
        shelfBooks={shelfBooks}
        filter={searching ? null : filter}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onImport={() => void actions.importBook()}
        onSortOrderChange={setSortOrder}
        onFilterChange={setFilter}
      />
      <div className="library-content">
        {searching ? (
          <LibrarySearchResults
            books={library.books}
            busyBookId={actions.busyBookId}
            searchQuery={search.query}
            searchInput={search.input}
            searchResults={search.results}
            searchStatus={search.status}
            searchError={search.error}
            onOpenAtPage={actions.openBookAtPage}
            onOpenBook={actions.openBook}
            onRelinkBook={actions.relinkBook}
          />
        ) : (
          <Library
            books={shownBooks}
            filtered={library.books.length > 0}
            loading={library.loading}
            error={library.error}
            busyBookId={actions.busyBookId}
            opening={actions.opening}
            onImport={actions.importBook}
            onOpen={actions.openBook}
            onRelink={actions.relinkBook}
            onRemove={actions.removeBook}
            onRename={actions.renameBook}
            collections={collections.collections}
            onCollectionChange={(collection, book, member) =>
              void (member
                ? collections.addBook(collection.id, book.id)
                : collections.removeBook(collection.id, book.id))
            }
          />
        )}
      </div>
    </div>
  );
}
