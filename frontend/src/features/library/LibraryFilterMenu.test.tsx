import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import type { BookSummary } from "../../shared/api/books";
import { I18nProvider } from "../../shared/i18n/i18n";
import { noLibraryFilter, type LibraryFilter } from "./libraryFilter";
import { LibraryFilterMenu } from "./LibraryFilterMenu";

const book: BookSummary = {
  id: "reading",
  title: "Reading",
  fileName: "reading.pdf",
  size: 1,
  pageCount: 10,
  lastPage: 4,
  importedAt: "2026-06-20T00:00:00Z",
  lastOpenedAt: "2026-06-21T00:00:00Z",
  coverUrl: "",
  coverStatus: "ready",
  available: true,
};

const books: BookSummary[] = [
  book,
  { ...book, id: "unread", lastOpenedAt: "" },
  { ...book, id: "unread-epub", lastOpenedAt: "", format: "epub" },
  { ...book, id: "finished-epub", lastPage: 10, format: "epub" },
];

function renderMenu(filter: LibraryFilter, onFilterChange = vi.fn()) {
  render(
    <I18nProvider initialLanguage="ja">
      <LibraryFilterMenu books={books} filter={filter} onFilterChange={onFilterChange} />
    </I18nProvider>,
  );
  return onFilterChange;
}

function option(group: "状態" | "形式", name: string) {
  return within(screen.getByRole("group", { name: group })).getByRole("menuitemradio", { name });
}

function checked(group: "状態" | "形式", name: string) {
  return option(group, name).getAttribute("aria-checked");
}

describe("LibraryFilterMenu", () => {
  it("counts each choice on the shelf and reports the chosen status", async () => {
    const onFilterChange = renderMenu(noLibraryFilter);
    const trigger = screen.getByRole("button", { name: "本を絞り込む" });
    expect(trigger.className).not.toContain("is-filtered");

    fireEvent.click(trigger);
    await screen.findByRole("menu");
    expect(checked("状態", "すべて（4冊）")).toBe("true");
    expect(checked("形式", "すべて（4冊）")).toBe("true");
    expect(option("状態", "読書中（1冊）")).toBeTruthy();
    expect(option("状態", "未読（2冊）")).toBeTruthy();
    expect(option("状態", "読了（1冊）")).toBeTruthy();
    expect(option("形式", "PDF（2冊）")).toBeTruthy();
    expect(option("形式", "EPUB（2冊）")).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "絞り込みを解除" })).toBeNull();

    fireEvent.click(option("状態", "未読（2冊）"));
    expect(onFilterChange).toHaveBeenCalledWith({ status: "unread", format: "all" });
  });

  it("counts one choice within the other, marks the filter, and clears it", async () => {
    const onFilterChange = renderMenu({ status: "unread", format: "epub" });
    const trigger = screen.getByRole("button", { name: "本を絞り込む: 未読 · EPUB" });
    expect(trigger.className).toContain("is-filtered");

    fireEvent.click(trigger);
    await screen.findByRole("menu");
    // Status counts are among EPUBs, format counts among unread books.
    expect(checked("状態", "未読（1冊）")).toBe("true");
    expect(checked("状態", "すべて（2冊）")).toBe("false");
    expect(checked("形式", "EPUB（1冊）")).toBe("true");
    expect(checked("形式", "すべて（2冊）")).toBe("false");
    expect(option("形式", "PDF（1冊）")).toBeTruthy();

    fireEvent.click(option("形式", "PDF（1冊）"));
    expect(onFilterChange).toHaveBeenLastCalledWith({ status: "unread", format: "pdf" });

    fireEvent.click(screen.getByRole("menuitem", { name: "絞り込みを解除" }));
    expect(onFilterChange).toHaveBeenLastCalledWith(noLibraryFilter);
  });
});
