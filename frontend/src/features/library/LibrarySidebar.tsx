import type { ReactElement, ReactNode } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { PlaceholderCover } from "./Library";
import {
  countBooks,
  libraryFormatFilters,
  libraryStatusFilters,
  type LibraryFilter,
} from "./libraryFilter";
import { readingProgress } from "./librarySort";
import { useProgressLabel } from "./useProgressLabel";

function mostRecentBook(books: readonly BookSummary[]): BookSummary | null {
  let recent: BookSummary | null = null;
  let recentTime = Number.NEGATIVE_INFINITY;
  for (const book of books) {
    if (!book.available || !book.lastOpenedAt) {
      continue;
    }
    const time = new Date(book.lastOpenedAt).getTime();
    if (!Number.isNaN(time) && time > recentTime) {
      recent = book;
      recentTime = time;
    }
  }
  return recent;
}

type LibrarySidebarProps = {
  books: BookSummary[];
  filter: LibraryFilter;
  search: ReactElement | null;
  /** The reader's own collections, shown after the built-in filters. */
  collections?: ReactNode;
  busyBookId: string;
  onFilterChange: (filter: LibraryFilter) => void;
  onSearch: () => void;
  onOpen: (book: BookSummary) => Promise<void>;
};

export function LibrarySidebar({
  books,
  filter,
  search,
  collections,
  busyBookId,
  onFilterChange,
  onSearch,
  onOpen,
}: LibrarySidebarProps) {
  const { t } = useTranslation();
  const progressLabel = useProgressLabel();
  const recent = mostRecentBook(books);
  const groups = [
    { id: "status", label: t("libraryFilter.status"), filters: libraryStatusFilters },
    { id: "format", label: t("libraryFilter.format"), filters: libraryFormatFilters },
  ];

  return (
    <nav className="library-sidebar glass" aria-label={t("libraryFilter.navigation")}>
      <div className="library-sidebar-search">
        {search ?? (
          <button
            type="button"
            className="library-sidebar-search-button"
            aria-label={t("librarySearch.open")}
            aria-keyshortcuts="Meta+F"
            onClick={onSearch}
          >
            <MagnifyingGlassIcon size={14} aria-hidden="true" />
            <span>{t("librarySearch.title")}</span>
            <kbd aria-hidden="true">⌘F</kbd>
          </button>
        )}
      </div>

      {groups.map((group) => (
        <div
          key={group.id}
          className="library-sidebar-group"
          role="group"
          aria-labelledby={`library-filter-${group.id}`}
        >
          <h2 id={`library-filter-${group.id}`} className="library-sidebar-label">
            {group.label}
          </h2>
          {group.filters.map((value) => {
            const label = t(`libraryFilter.${value}`);
            const count = countBooks(books, value);
            return (
              <button
                key={value}
                type="button"
                className="library-sidebar-item"
                data-filter={value}
                aria-label={t("libraryFilter.itemLabel", { label, count })}
                aria-pressed={filter === value}
                onClick={() => onFilterChange(value)}
              >
                <span className="library-sidebar-dot" aria-hidden="true" />
                <span className="library-sidebar-item-label">{label}</span>
                <span className="library-sidebar-count" aria-hidden="true">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ))}

      {collections}

      {recent && (
        <section className="library-recent" aria-label={t("library.recentlyOpened")}>
          <div className="library-recent-book">
            <span className="library-recent-cover" aria-hidden="true">
              {recent.coverUrl ? (
                <img src={recent.coverUrl} alt="" />
              ) : (
                <PlaceholderCover book={recent} />
              )}
            </span>
            <div className="library-recent-copy">
              <span className="library-recent-kicker">{t("library.recentlyOpened")}</span>
              <h2 title={recent.title}>{recent.title}</h2>
              <span className="library-recent-progress-label">{progressLabel(recent)}</span>
            </div>
          </div>
          <span className="library-recent-progress" aria-hidden="true">
            <span style={{ width: `${readingProgress(recent)}%` }} />
          </span>
          <button
            type="button"
            className="solid-button"
            aria-label={t("library.continueBook", { title: recent.title })}
            disabled={busyBookId === recent.id}
            onClick={() => void onOpen(recent)}
          >
            {busyBookId === recent.id ? t("library.opening") : t("library.continue")}
          </button>
        </section>
      )}
    </nav>
  );
}
