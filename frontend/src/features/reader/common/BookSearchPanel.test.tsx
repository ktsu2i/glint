import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { BookSearchPanel } from "./BookSearchPanel";

function renderPanel(searching: boolean) {
  render(
    <I18nProvider initialLanguage="en">
      <BookSearchPanel
        inputRef={null}
        query="needle"
        onQueryChange={vi.fn()}
        onSubmit={vi.fn()}
        submittedQuery="needle"
        searching={searching}
        error=""
        results={[]}
        describeResult={vi.fn()}
        onSelectResult={vi.fn()}
      />
    </I18nProvider>,
  );
}

describe("BookSearchPanel", () => {
  it("says the search is running while results are on their way", () => {
    renderPanel(true);

    expect(screen.getByText(/Searching for .*needle/)).not.toBeNull();
    expect(screen.getByRole("button", { name: "Searching" }).hasAttribute("disabled")).toBe(true);
  });

  it("says when nothing matched", () => {
    renderPanel(false);

    expect(screen.getByText("“needle” was not found.")).not.toBeNull();
  });
});
