import { Tooltip } from "@base-ui/react/tooltip";
import { PlusIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import { noLibraryFilter, type LibraryFilter } from "./libraryFilter";
import { LibraryFilterMenu, useFilterLabels } from "./LibraryFilterMenu";
import type { LibrarySortOrder } from "./librarySort";
import { LibrarySortMenu } from "./LibrarySortMenu";
import { shortcutHint } from "../../shared/shortcuts/keymap";
import { useKeymap } from "../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../shared/shortcuts/useShortcutHints";

type LibraryTopBarProps = {
  title: string;
  /** Number of books on the shelf, or null while searching or loading. */
  count: number | null;
  opening: boolean;
  sortOrder: LibrarySortOrder | null;
  /** The books on the shelf before the filter, counted in the filter menu. */
  shelfBooks: readonly BookSummary[];
  /** The shelf's filter, or null while searching, which hides the filter menu. */
  filter: LibraryFilter | null;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onImport: () => void;
  onSortOrderChange: (order: LibrarySortOrder) => void;
  onFilterChange: (filter: LibraryFilter) => void;
};

export function LibraryTopBar({
  title,
  count,
  opening,
  sortOrder,
  shelfBooks,
  filter,
  sidebarOpen,
  onToggleSidebar,
  onImport,
  onSortOrderChange,
  onFilterChange,
}: LibraryTopBarProps) {
  const { t } = useTranslation();
  const filterLabels = useFilterLabels(filter ?? noLibraryFilter);
  const keymap = useKeymap();
  const sidebarHint = shortcutHint(keymap, "library.toggleSidebar");
  const addHint = shortcutHint(keymap, "library.addBook");
  const showHints = useShortcutHintsShown();
  const sidebarLabel = sidebarOpen ? t("library.hideSidebar") : t("library.showSidebar");
  return (
    <header className="library-topbar">
      <Tooltip.Root>
        <Tooltip.Trigger
          className="glass-button library-sidebar-toggle"
          render={
            <button
              type="button"
              aria-label={sidebarLabel}
              aria-keyshortcuts={sidebarHint?.aria}
              onClick={onToggleSidebar}
            />
          }
        >
          <SidebarSimpleIcon size={17} aria-hidden="true" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner className="tooltip-positioner" side="bottom" sideOffset={7}>
            <Tooltip.Popup className="tooltip-popup library-sidebar-tooltip">
              {sidebarLabel}
              {showHints && sidebarHint && <kbd>{sidebarHint.label}</kbd>}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
      <h1 id="library-title" className="library-topbar-title">
        {title}
      </h1>
      {count !== null && (
        <span className="library-topbar-count">
          {[t("library.bookCount", { count }), ...filterLabels].join(t("libraryFilter.separator"))}
        </span>
      )}
      <span className="library-topbar-spacer" />
      {filter && (
        <LibraryFilterMenu books={shelfBooks} filter={filter} onFilterChange={onFilterChange} />
      )}
      {sortOrder && <LibrarySortMenu order={sortOrder} onOrderChange={onSortOrderChange} />}
      <button
        type="button"
        className="solid-button"
        aria-keyshortcuts={addHint?.aria}
        onClick={onImport}
        disabled={opening}
      >
        <PlusIcon size={13} weight="bold" aria-hidden="true" />
        {opening ? t("app.choosingBook") : t("app.addBook")}
        {showHints && addHint && <kbd aria-hidden="true">{addHint.label}</kbd>}
      </button>
    </header>
  );
}
