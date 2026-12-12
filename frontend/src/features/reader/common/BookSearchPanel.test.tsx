import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { BookSearchPanel } from "./BookSearchPanel";

function renderPanel(searching: boolean) {
  return render(
    <I18nProvider initialLanguage="en">
      <BookSearchPanel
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
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("focuses its input once the sheet has laid out", () => {
    let frame: FrameRequestCallback | undefined;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frame = callback;
      return 1;
    });
    renderPanel(false);
    const input = screen.getByRole("searchbox");
    expect(document.activeElement).not.toBe(input);

    frame?.(0);
    expect(document.activeElement).toBe(input);
  });

  it("drops the pending focus when it closes first", () => {
    vi.spyOn(window, "requestAnimationFrame").mockReturnValue(7);
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = renderPanel(false);

    unmount();
    expect(cancel).toHaveBeenCalledWith(7);
  });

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
