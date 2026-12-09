import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { elementAnchor, LinkPreview, linkPreviewStyle } from "./LinkPreview";

function box(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height } as DOMRect;
}

describe("elementAnchor", () => {
  it("measures an element from the reader's corner", () => {
    const reader = document.createElement("section");
    const link = document.createElement("a");
    vi.spyOn(reader, "getBoundingClientRect").mockReturnValue(box(10, 20, 800, 600));
    vi.spyOn(link, "getBoundingClientRect").mockReturnValue(box(110, 420, 40, 16));

    expect(elementAnchor(link, reader)).toEqual({ x: 120, top: 400, bottom: 416, width: 800 });
    expect(elementAnchor(link, null)).toBeNull();
  });
});

describe("linkPreviewStyle", () => {
  it("opens above a link with room above it, inside the reader", () => {
    expect(linkPreviewStyle({ x: 20, top: 500, bottom: 516, width: 800 })).toEqual({
      left: "222px",
      top: "492px",
      transform: "translate(-50%, -100%)",
    });
    expect(linkPreviewStyle({ x: 790, top: 500, bottom: 516, width: 800 })).toEqual({
      left: "578px",
      top: "492px",
      transform: "translate(-50%, -100%)",
    });
  });

  it("opens below a link near the top, and leaves an unmeasured reader as it is", () => {
    expect(linkPreviewStyle({ x: 30, top: 40, bottom: 56, width: 0 })).toEqual({
      left: "30px",
      top: "64px",
    });
  });
});

describe("LinkPreview", () => {
  it("shows what a link leads to with a button to go there", () => {
    const onGo = vi.fn();
    const onPointerEnter = vi.fn();
    const onPointerLeave = vi.fn();
    render(
      <LinkPreview
        anchor={{ x: 400, top: 500, bottom: 516, width: 800 }}
        label="Preview"
        goLabel="Go"
        onGo={onGo}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      >
        <p>Note text</p>
      </LinkPreview>,
    );

    const dialog = screen.getByRole("dialog", { name: "Preview" });
    expect(dialog.textContent).toContain("Note text");
    fireEvent.pointerEnter(dialog);
    fireEvent.pointerLeave(dialog);
    fireEvent.click(screen.getByRole("button", { name: "Go" }));

    expect(onPointerEnter).toHaveBeenCalledTimes(1);
    expect(onPointerLeave).toHaveBeenCalledTimes(1);
    expect(onGo).toHaveBeenCalledTimes(1);
  });
});
