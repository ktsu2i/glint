import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { BookmarkList, HighlightList } from "./AnnotationLists";

function renderInEnglish(node: ReactNode) {
  return render(<I18nProvider initialLanguage="en">{node}</I18nProvider>);
}

describe("BookmarkList", () => {
  it("says the bookmarks are loading", () => {
    renderInEnglish(
      <BookmarkList loaded={false} error="" busy={false} entries={[]} emptyMessage="none" />,
    );

    expect(screen.getByText("Loading bookmarks…")).not.toBeNull();
  });

  it("shows the error in place of the empty message", () => {
    renderInEnglish(
      <BookmarkList loaded error="load failed" busy={false} entries={[]} emptyMessage="none" />,
    );

    expect(screen.getByText("load failed").className).toContain("is-error");
  });
});

describe("HighlightList", () => {
  it("says the highlights are loading", () => {
    renderInEnglish(<HighlightList loaded={false} error="" busy={false} entries={[]} />);

    expect(screen.getByText("Loading highlights…")).not.toBeNull();
  });

  it("shows the error in place of the empty message", () => {
    renderInEnglish(<HighlightList loaded error="load failed" busy={false} entries={[]} />);

    expect(screen.getByText("load failed").className).toContain("is-error");
  });

  it("shows a note under the highlighted text", () => {
    const entry = {
      color: "yellow" as const,
      active: false,
      place: "Page 2",
      goLabel: "Go",
      removeLabel: "Remove",
      onGo: () => {},
      onRemove: () => {},
    };
    renderInEnglish(
      <HighlightList
        loaded
        error=""
        busy={false}
        entries={[
          { ...entry, key: 1, text: "noted passage", note: "my thought" },
          { ...entry, key: 2, text: "plain passage", note: "" },
        ]}
      />,
    );

    const items = screen.getAllByRole("listitem");
    expect(items[0]?.textContent).toContain("my thought");
    expect(items[1]?.querySelector(".reader-highlight-list-note")).toBeNull();
  });
});
