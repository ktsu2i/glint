import { Tooltip } from "@base-ui/react/tooltip";
import { PlusIcon, SidebarSimpleIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { LibrarySortOrder } from "./librarySort";
import { LibrarySortMenu } from "./LibrarySortMenu";

type LibraryTopBarProps = {
  title: string;
  /** Number of books on the shelf, or null while searching or loading. */
  count: number | null;
  opening: boolean;
  sortOrder: LibrarySortOrder | null;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onImport: () => void;
  onSortOrderChange: (order: LibrarySortOrder) => void;
};

export function LibraryTopBar({
  title,
  count,
  opening,
  sortOrder,
  sidebarOpen,
  onToggleSidebar,
  onImport,
  onSortOrderChange,
}: LibraryTopBarProps) {
  const { t } = useTranslation();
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
              aria-keyshortcuts="Meta+B"
              onClick={onToggleSidebar}
            />
          }
        >
          <SidebarSimpleIcon size={17} aria-hidden="true" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="bottom" sideOffset={7}>
            <Tooltip.Popup className="tooltip-popup library-sidebar-tooltip">
              {sidebarLabel}
              <kbd>⌘B</kbd>
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
      <h1 id="library-title" className="library-topbar-title">
        {title}
      </h1>
      {count !== null && (
        <span className="library-topbar-count">{t("library.bookCount", { count })}</span>
      )}
      <span className="library-topbar-spacer" />
      {sortOrder && <LibrarySortMenu order={sortOrder} onOrderChange={onSortOrderChange} />}
      <button
        type="button"
        className="solid-button"
        aria-keyshortcuts="Meta+O"
        onClick={onImport}
        disabled={opening}
      >
        <PlusIcon size={13} weight="bold" aria-hidden="true" />
        {opening ? t("app.choosingBook") : t("app.addBook")}
        <kbd aria-hidden="true">⌘O</kbd>
      </button>
    </header>
  );
}
