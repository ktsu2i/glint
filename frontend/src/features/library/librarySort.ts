import { useCallback } from "react";
import { getLibrarySettings, saveLibrarySettings } from "./api";
import { onLibrarySettingsChanged } from "../../shared/api/events";
import type { BookSummary } from "../../shared/api/books";
import { createSettingStore, useSettingStore } from "../../shared/lib/settingStore";

export const librarySortOrders = ["recent", "added", "title", "progress"] as const;

export type LibrarySortOrder = (typeof librarySortOrders)[number];

export function readingProgress(book: BookSummary): number {
  if (book.pageCount < 1) {
    return 0;
  }
  return Math.min(100, Math.max(0, (book.lastPage / book.pageCount) * 100));
}

function time(value: string): number {
  if (!value) {
    return Number.NEGATIVE_INFINITY;
  }
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

function compareNewest(a: number, b: number): number {
  if (a === b) {
    return 0;
  }
  return a < b ? 1 : -1;
}

function compareRecent(a: BookSummary, b: BookSummary): number {
  return (
    compareNewest(time(a.lastOpenedAt), time(b.lastOpenedAt)) ||
    compareNewest(time(a.importedAt), time(b.importedAt))
  );
}

export function sortBooks(
  books: readonly BookSummary[],
  order: LibrarySortOrder,
  locale: string,
): BookSummary[] {
  const sorted = [...books];
  switch (order) {
    case "added":
      sorted.sort(
        (a, b) => compareNewest(time(a.importedAt), time(b.importedAt)) || compareRecent(a, b),
      );
      break;
    case "title": {
      const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
      sorted.sort((a, b) => collator.compare(a.title, b.title) || compareRecent(a, b));
      break;
    }
    case "progress":
      sorted.sort((a, b) => readingProgress(b) - readingProgress(a) || compareRecent(a, b));
      break;
    case "recent":
      sorted.sort(compareRecent);
  }
  return sorted;
}

function isSortOrder(value: unknown): value is LibrarySortOrder {
  return librarySortOrders.some((order) => order === value);
}

async function loadSortOrder(): Promise<LibrarySortOrder> {
  const saved = await getLibrarySettings();
  return isSortOrder(saved.sortOrder) ? saved.sortOrder : "recent";
}

const sortOrderStore = createSettingStore<LibrarySortOrder>({
  initial: "recent",
  load: loadSortOrder,
  // The settings window can change the order too.
  follow: ({ reload }) => onLibrarySettingsChanged(reload),
  onLoadError: (reason) => console.warn("Loading the library sort order failed", reason),
});

export function useLibrarySortOrder(): [LibrarySortOrder, (order: LibrarySortOrder) => void] {
  const order = useSettingStore(sortOrderStore).value;

  const changeOrder = useCallback((next: LibrarySortOrder) => {
    if (!isSortOrder(next)) {
      return;
    }
    sortOrderStore.set(next);
    saveLibrarySettings({ sortOrder: next }).catch((reason: unknown) => {
      console.warn("Saving the library sort order failed", reason);
    });
  }, []);
  return [order, changeOrder];
}
