import { fireEvent, render, screen } from "@testing-library/react";
import { Tooltip } from "@base-ui/react/tooltip";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../shared/i18n/i18n";
import { noLibraryFilter } from "./libraryFilter";
import { LibraryTopBar } from "./LibraryTopBar";

const defaultProps = {
  title: "All Books",
  count: 1,
  opening: false,
  sortOrder: "recent" as const,
  shelfBooks: [],
  filter: noLibraryFilter,
  sidebarOpen: true,
  onToggleSidebar: vi.fn(),
  onImport: vi.fn(),
  onSortOrderChange: vi.fn(),
  onFilterChange: vi.fn(),
};

function renderTopBar(props: Partial<Parameters<typeof LibraryTopBar>[0]> = {}) {
  return render(
    <I18nProvider initialLanguage="en">
      <Tooltip.Provider delay={0}>
        <LibraryTopBar {...defaultProps} {...props} />
      </Tooltip.Provider>
    </I18nProvider>,
  );
}

describe("LibraryTopBar", () => {
  it("titles the shelf and counts its books in the singular and plural", () => {
    const { unmount } = renderTopBar();
    expect(screen.getByRole("heading", { name: "All Books", level: 1 })).toBeTruthy();
    expect(screen.getByText("1 book")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sort books: Recently Opened" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter books" })).toBeTruthy();
    unmount();

    renderTopBar({ count: 2 });
    expect(screen.getByText("2 books")).toBeTruthy();
  });

  it("names the filter next to the count", () => {
    renderTopBar({ count: 3, filter: { status: "unread", format: "epub" } });
    expect(screen.getByText("3 books · Unread · EPUB")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter books: Unread · EPUB" })).toBeTruthy();
  });

  it("hides the count, the sort menu, and the filter menu while searching", () => {
    renderTopBar({ title: "Search the library", count: null, sortOrder: null, filter: null });
    expect(screen.queryByText(/book/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Sort books/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Filter books/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Add Book" })).toBeTruthy();
  });

  it("shows the shortcut that adds a book", () => {
    renderTopBar();
    const button = screen.getByRole("button", { name: "Add Book" });
    expect(button.getAttribute("aria-keyshortcuts")).toBe("Meta+O");
    expect(button.querySelector("kbd")?.textContent).toBe("⌘O");
  });

  it("names the sidebar toggle after what it does next", () => {
    const onToggleSidebar = vi.fn();
    const { unmount } = renderTopBar({ onToggleSidebar });
    const hide = screen.getByRole("button", { name: "Hide sidebar" });
    expect(hide.getAttribute("aria-keyshortcuts")).toBe("Meta+B");
    fireEvent.click(hide);
    expect(onToggleSidebar).toHaveBeenCalledTimes(1);
    unmount();

    renderTopBar({ sidebarOpen: false });
    expect(screen.getByRole("button", { name: "Show sidebar" })).toBeTruthy();
  });

  it("shows the sidebar shortcut in a tooltip on hover", async () => {
    renderTopBar();
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Hide sidebar" }));
    fireEvent.mouseMove(screen.getByRole("button", { name: "Hide sidebar" }));
    const shortcut = await screen.findByText("⌘B");
    expect(shortcut.tagName).toBe("KBD");
    expect(shortcut.parentElement?.textContent).toBe("Hide sidebar⌘B");
  });
});
