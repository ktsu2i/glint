import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Library } from "./Library";
import { LibrarySearchField, LibrarySearchResults } from "./LibrarySearch";
import { filterBooks, type LibraryFilter } from "./libraryFilter";
import { LibrarySidebar } from "./LibrarySidebar";
import { LibraryTopBar } from "./LibraryTopBar";
import { sortBooks, type useLibrarySortOrder } from "./librarySort";
import type { LibraryActions } from "./useLibraryActions";
import type { LibraryBooks } from "./useLibraryBooks";
import type { LibrarySearch } from "./useLibrarySearch";
import "./library.css";

type LibraryScreenProps = {
  mode: "shelf" | "search";
  library: LibraryBooks;
  search: LibrarySearch;
  actions: LibraryActions;
  sort: ReturnType<typeof useLibrarySortOrder>;
  filter: [LibraryFilter, (filter: LibraryFilter) => void];
  sidebar: [boolean, (open: boolean) => void];
  onOpenSearch: () => void;
  onCloseSearch: () => void;
};

export function LibraryScreen({
  mode,
  library,
  search,
  actions,
  sort: [sortOrder, setSortOrder],
  filter: [filter, setFilter],
  sidebar: [sidebarOpen, setSidebarOpen],
  onOpenSearch,
  onCloseSearch,
}: LibraryScreenProps) {
  const { t, i18n } = useTranslation();
  const shelfBooks = useMemo(
    () => sortBooks(filterBooks(library.books, filter), sortOrder, i18n.language),
    [library.books, filter, sortOrder, i18n.language],
  );
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);

  const searching = mode === "search";

  // The search field lives in the sidebar, so opening the search shows it.
  const openSearch = useCallback(() => {
    setSidebarOpen(true);
    onOpenSearch();
    setSearchFocusSignal((current) => current + 1);
  }, [onOpenSearch, setSidebarOpen]);

  // Hiding the sidebar also leaves the search, whose field goes with it.
  const toggleSidebar = useCallback(() => {
    if (sidebarOpen && searching) {
      onCloseSearch();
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

  const changeFilter = (next: LibraryFilter) => {
    setFilter(next);
    if (searching) {
      onCloseSearch();
    }
  };

  return (
    <div className="library-screen ambient" data-sidebar={sidebarOpen ? "shown" : "hidden"}>
      {sidebarOpen && (
        <LibrarySidebar
          books={library.books}
          filter={filter}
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
          busyBookId={actions.busyBookId}
          onFilterChange={changeFilter}
          onSearch={openSearch}
          onOpen={actions.openBook}
        />
      )}
      <LibraryTopBar
        title={searching ? t("librarySearch.title") : t(`libraryFilter.${filter}`)}
        count={searching || library.loading ? null : shelfBooks.length}
        opening={actions.opening}
        sortOrder={searching ? null : sortOrder}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onImport={() => void actions.importBook()}
        onSortOrderChange={setSortOrder}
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
            books={shelfBooks}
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
          />
        )}
      </div>
    </div>
  );
}
