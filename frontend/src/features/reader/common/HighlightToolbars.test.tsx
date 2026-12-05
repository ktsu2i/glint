import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import {
  floatingStyle,
  HighlightActionsToolbar,
  SelectionHighlightToolbar,
} from "./HighlightToolbars";

describe("floatingStyle", () => {
  it("keeps the anchor as it is when the reader has no width", () => {
    expect(floatingStyle({ x: 5, top: 200, bottom: 220, width: 0 }).left).toBe("5px");
  });

  it("keeps the toolbar inside the reader and below an anchor near the top", () => {
    expect(floatingStyle({ x: 5, top: 20, bottom: 40, width: 400 })).toEqual({
      left: "110px",
      top: "50px",
    });
  });
});

describe("SelectionHighlightToolbar", () => {
  it("keeps the selection when it is pressed", () => {
    render(
      <I18nProvider initialLanguage="en">
        <SelectionHighlightToolbar
          style={{ left: "0px", top: "0px" }}
          busy={false}
          onPick={vi.fn()}
        />
      </I18nProvider>,
    );

    const toolbar = screen.getByRole("toolbar", { name: "Highlight the selection" });
    expect(fireEvent.mouseDown(toolbar)).toBe(false);
  });
});

describe("HighlightActionsToolbar", () => {
  it("does not recolor a highlight to its own color", () => {
    const onRecolor = vi.fn();
    render(
      <I18nProvider initialLanguage="en">
        <HighlightActionsToolbar
          style={{ left: "0px", top: "0px" }}
          color="yellow"
          busy={false}
          onRecolor={onRecolor}
          onRemove={vi.fn()}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Change to yellow" }));
    expect(onRecolor).not.toHaveBeenCalled();
  });
});
