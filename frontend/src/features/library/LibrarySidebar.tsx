import type { ReactElement, ReactNode } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { PlaceholderCover } from "./Library";
import type { LibraryShelf } from "./libraryFilter";
import { readingProgress } from "./librarySort";
import { useProgressLabel } from "./useProgressLabel";
import { shortcutHint } from "../../shared/shortcuts/keymap";
import { useKeymap } from "../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../shared/shortcuts/useShortcutHints";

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
  shelf: LibraryShelf;
  search: ReactElement | null;
  /** The reader's own collections, shown after the whole library. */
  collections?: ReactNode;
  busyBookId: string;
  onShelfChange: (shelf: LibraryShelf) => void;
  onSearch: () => void;
  onOpen: (book: BookSummary) => Promise<void>;
};

export function LibrarySidebar({
  books,
  shelf,
  search,
  collections,
  busyBookId,
  onShelfChange,
  onSearch,
  onOpen,
}: LibrarySidebarProps) {
  const { t } = useTranslation();
  const searchHint = shortcutHint(useKeymap(), "library.search");
  const showHints = useShortcutHintsShown();
  const progressLabel = useProgressLabel();
  const recent = mostRecentBook(books);
  const allLabel = t("libraryShelf.all");

  return (
    <nav className="library-sidebar glass" aria-label={t("libraryShelf.navigation")}>
      <div className="library-sidebar-search">
        {search ?? (
          <button
            type="button"
            className="library-sidebar-search-button"
            aria-label={t("librarySearch.open")}
            aria-keyshortcuts={searchHint?.aria}
            onClick={onSearch}
          >
            <MagnifyingGlassIcon size={14} aria-hidden="true" />
            <span>{t("librarySearch.title")}</span>
            {showHints && searchHint && <kbd aria-hidden="true">{searchHint.label}</kbd>}
          </button>
        )}
      </div>

      {/* The whole library stands alone at the top, above the collections' group. */}
      <div className="library-sidebar-group">
        <button
          type="button"
          className="library-sidebar-item"
          data-shelf="all"
          aria-label={t("library.itemLabel", { label: allLabel, count: books.length })}
          aria-pressed={shelf === "all"}
          onClick={() => onShelfChange("all")}
        >
          <span className="library-sidebar-dot" aria-hidden="true" />
          <span className="library-sidebar-item-label">{allLabel}</span>
          <span className="library-sidebar-count" aria-hidden="true">
            {books.length}
          </span>
        </button>
      </div>

      {collections}

      {recent && (
        <section className="library-recent" aria-label={t("library.recentlyOpened")}>
          <div className="library-recent-book">
            <span className="library-recent-cover" aria-hidden="true">
              {recent.coverUrl ? (
                <img src={recent.coverUrl} alt="" decoding="sync" />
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
