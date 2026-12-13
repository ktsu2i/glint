import { Tooltip } from "@base-ui/react/tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { pressTopBarButton, ReaderTopBar, type TopBarButtons } from "./ReaderTopBar";

function keysOf(name: string) {
  return screen.getByRole("button", { name }).getAttribute("aria-keyshortcuts");
}

function buttons(overrides: Partial<TopBarButtons> = {}): TopBarButtons {
  return {
    ready: true,
    readAloud: { supported: true, active: false, onToggle: vi.fn() },
    bookmark: { label: "Bookmark", active: false, disabled: false, onToggle: vi.fn() },
    viewMenu: { open: false, icon: null, onToggle: vi.fn() },
    ...overrides,
  };
}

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

  it("shows the keys of the buttons on the right", () => {
    render(
      <I18nProvider initialLanguage="en">
        <Tooltip.Provider>
          <ReaderTopBar
            ready
            title="Guide"
            subtitle=""
            openPanel={null}
            onTogglePanel={vi.fn()}
            readAloud={{ supported: true, active: false, onToggle: vi.fn() }}
            bookmark={{ label: "Bookmark", active: false, disabled: false, onToggle: vi.fn() }}
            viewMenu={{ open: false, icon: null, onToggle: vi.fn() }}
            onHoverChange={vi.fn()}
            onFocusChange={vi.fn()}
            onBack={undefined}
          />
        </Tooltip.Provider>
      </I18nProvider>,
    );
    expect(keysOf("Bookmark")).toBe("Meta+D");
    expect(keysOf("Start read aloud")).toBe("Meta+Shift+R");
    expect(keysOf("View")).toBe("Meta+Shift+L");
  });
});

describe("pressTopBarButton", () => {
  it("presses the button the action stands for", () => {
    const bar = buttons();
    pressTopBarButton("reader.bookmarkPage", bar);
    pressTopBarButton("reader.readAloud", bar);
    pressTopBarButton("reader.viewMenu", bar);
    expect(bar.bookmark.onToggle).toHaveBeenCalledOnce();
    expect(bar.readAloud.onToggle).toHaveBeenCalledOnce();
    expect(bar.viewMenu.onToggle).toHaveBeenCalledOnce();
  });

  it("leaves disabled buttons alone, as a click would", () => {
    const loading = buttons({ ready: false });
    pressTopBarButton("reader.bookmarkPage", loading);
    pressTopBarButton("reader.readAloud", loading);
    pressTopBarButton("reader.viewMenu", loading);
    expect(loading.bookmark.onToggle).not.toHaveBeenCalled();
    expect(loading.readAloud.onToggle).not.toHaveBeenCalled();
    // The View button works before the book is ready.
    expect(loading.viewMenu.onToggle).toHaveBeenCalledOnce();

    const busy = buttons({
      readAloud: { supported: false, active: false, onToggle: vi.fn() },
      bookmark: { label: "Bookmark", active: false, disabled: true, onToggle: vi.fn() },
    });
    pressTopBarButton("reader.bookmarkPage", busy);
    pressTopBarButton("reader.readAloud", busy);
    expect(busy.bookmark.onToggle).not.toHaveBeenCalled();
    expect(busy.readAloud.onToggle).not.toHaveBeenCalled();
  });
});
