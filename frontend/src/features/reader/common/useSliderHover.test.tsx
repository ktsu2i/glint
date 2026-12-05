import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { sliderValueAt, useSliderHover } from "./useSliderHover";

const rect = { left: 100, width: 218 };
const thumb = 18;

describe("sliderValueAt", () => {
  it("maps the thumb center travel onto the value range", () => {
    const range = { min: 1, max: 11, rtl: false };
    expect(sliderValueAt(rect, 109, thumb, range)).toBe(1);
    expect(sliderValueAt(rect, 209, thumb, range)).toBe(6);
    expect(sliderValueAt(rect, 309, thumb, range)).toBe(11);
  });

  it("clamps positions beyond either end", () => {
    const range = { min: 1, max: 11, rtl: false };
    expect(sliderValueAt(rect, 0, thumb, range)).toBe(1);
    expect(sliderValueAt(rect, 1000, thumb, range)).toBe(11);
  });

  it("rounds to the nearest step", () => {
    const range = { min: 1, max: 11, rtl: false };
    expect(sliderValueAt(rect, 109 + 9, thumb, range)).toBe(1);
    expect(sliderValueAt(rect, 109 + 11, thumb, range)).toBe(2);
  });

  it("reverses the direction for right-to-left books", () => {
    const range = { min: 1, max: 11, rtl: true };
    expect(sliderValueAt(rect, 109, thumb, range)).toBe(11);
    expect(sliderValueAt(rect, 309, thumb, range)).toBe(1);
  });

  it("returns the minimum when the rail has no room", () => {
    expect(sliderValueAt({ left: 0, width: 10 }, 5, thumb, { min: 1, max: 5, rtl: false })).toBe(1);
  });
});

function Rail({
  disabled = false,
  onSeek,
}: {
  disabled?: boolean;
  onSeek: (value: number) => void;
}) {
  const hover = useSliderHover({ min: 1, max: 11, rtl: false, onSeek });
  return (
    <div data-testid="rail" {...hover.handlers}>
      <input
        type="range"
        min={1}
        max={11}
        defaultValue={4}
        disabled={disabled}
        aria-label="slider"
      />
      <button type="button" className="reader-slider-bookmark" aria-label="marker" />
      <output>{hover.value ?? "none"}</output>
    </div>
  );
}

function renderRail(props: { disabled?: boolean } = {}) {
  const onSeek = vi.fn();
  render(<Rail {...props} onSeek={onSeek} />);
  const rail = screen.getByTestId("rail");
  vi.spyOn(rail, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 218, 30));
  return { rail, onSeek, shown: () => screen.getByRole("status").textContent };
}

describe("useSliderHover", () => {
  it("shows nothing over a disabled slider or a bookmark", () => {
    const { rail, shown } = renderRail({ disabled: true });

    fireEvent.pointerMove(rail, { clientX: 209 });
    expect(shown()).toBe("none");
    fireEvent.pointerUp(rail, { clientX: 209 });
    expect(shown()).toBe("none");
  });

  it("follows the thumb while dragging and keeps showing it outside the rail", () => {
    const { rail, onSeek, shown } = renderRail();

    fireEvent.pointerDown(rail, { clientX: 109, clientY: 0 });
    fireEvent.pointerMove(rail, { clientX: 209, buttons: 1 });
    expect(shown()).toBe("4");
    fireEvent.pointerLeave(rail);
    expect(shown()).toBe("4");

    fireEvent.pointerUp(window);
    expect(shown()).toBe("none");
    fireEvent.pointerUp(rail, { clientX: 209 });
    expect(onSeek).not.toHaveBeenCalled();
  });

  it("leaves a press on a bookmark to the bookmark", () => {
    const { onSeek } = renderRail();
    const marker = screen.getByRole("button", { name: "marker" });

    fireEvent.pointerMove(marker, { clientX: 209 });
    fireEvent.pointerDown(marker, { clientX: 209, clientY: 0 });
    fireEvent.pointerUp(marker, { clientX: 209, clientY: 0 });
    fireEvent.pointerUp(window);

    expect(onSeek).not.toHaveBeenCalled();
  });

  it("does not clear the hover after a press that already ended on the rail", () => {
    const { rail, onSeek, shown } = renderRail();

    fireEvent.pointerDown(rail, { clientX: 209, clientY: 0 });
    fireEvent.pointerUp(rail, { clientX: 209, clientY: 0 });
    fireEvent.pointerUp(window);

    expect(onSeek).toHaveBeenCalledWith(6);
    expect(shown()).toBe("6");
  });
});
