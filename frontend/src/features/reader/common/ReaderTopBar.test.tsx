import { Tooltip } from "@base-ui/react/tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { ReaderTopBar } from "./ReaderTopBar";

describe("ReaderTopBar", () => {
  it("reports focus until it moves out of the bar", () => {
    const onFocusChange = vi.fn();
    render(
      <I18nProvider initialLanguage="en">
        <Tooltip.Provider>
          <ReaderTopBar
            ready
            title="Guide"
            subtitle=""
            openPanel={null}
            onTogglePanel={vi.fn()}
            readAloud={{ supported: false, active: false, onToggle: vi.fn() }}
            bookmark={{ label: "Bookmark", active: false, disabled: false, onToggle: vi.fn() }}
            viewMenu={{ open: false, icon: null, onToggle: vi.fn() }}
            onHoverChange={vi.fn()}
            onFocusChange={onFocusChange}
            onBack={vi.fn()}
          />
        </Tooltip.Provider>
      </I18nProvider>,
    );
    const back = screen.getByRole("button", { name: /Library/ });
    const bookmark = screen.getByRole("button", { name: "Bookmark" });

    fireEvent.focus(back);
    expect(onFocusChange).toHaveBeenLastCalledWith(true);

    fireEvent.blur(back, { relatedTarget: bookmark });
    expect(onFocusChange).not.toHaveBeenCalledWith(false);

    fireEvent.blur(bookmark, { relatedTarget: document.body });
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
  });
});
