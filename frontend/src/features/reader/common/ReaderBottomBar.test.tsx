import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { ReaderBottomBar, type HistoryMarker } from "./ReaderBottomBar";

const turn = { label: "turn", disabled: false, onClick: vi.fn() };

function renderBar(onSeek: (value: number) => void, history: HistoryMarker | null = null) {
  render(
    <I18nProvider initialLanguage="en">
      <ReaderBottomBar
        left={turn}
        right={turn}
        counter={null}
        rtl={false}
        slider={<input type="range" min={1} max={11} defaultValue={1} aria-label="slider" />}
        markers={[]}
        seek={{ min: 1, max: 11, onSeek, renderHover: (value) => `page ${value}` }}
        history={history}
      />
    </I18nProvider>,
  );
  const slider = screen.getByLabelText("slider");
  const rail = slider.parentElement;
  if (!rail) {
    throw new Error("rail not found");
  }
  // 218px wide with an 18px thumb leaves 20px per page.
  vi.spyOn(rail, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 218, 30));
  return slider;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ReaderBottomBar slider hover", () => {
  it("shows the page under the pointer and seeks to it on click", () => {
    const onSeek = vi.fn();
    const slider = renderBar(onSeek);

    fireEvent.pointerMove(slider, { clientX: 209 });
    expect(screen.queryByText("page 6")).not.toBeNull();

    fireEvent.pointerDown(slider, { clientX: 209, clientY: 10 });
    fireEvent.pointerUp(slider, { clientX: 209, clientY: 10 });
    expect(onSeek).toHaveBeenCalledWith(6);
  });

  it("does not seek after a drag", () => {
    const onSeek = vi.fn();
    const slider = renderBar(onSeek);

    fireEvent.pointerDown(slider, { clientX: 109, clientY: 10 });
    fireEvent.pointerUp(slider, { clientX: 209, clientY: 10 });
    expect(onSeek).not.toHaveBeenCalled();
  });

  it("shifts the hover card back inside the window", () => {
    const slider = renderBar(vi.fn());
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(window.innerWidth - 50, 0, 100, 30),
    );

    fireEvent.pointerMove(slider, { clientX: 209 });
    const card = screen.getByText("page 6");
    expect(card.style.getPropertyValue("--hover-shift")).toBe("-58px");
  });

  it("hides the hover card when the pointer leaves", () => {
    const slider = renderBar(vi.fn());

    fireEvent.pointerMove(slider, { clientX: 209 });
    fireEvent.pointerLeave(slider.parentElement as HTMLElement);
    expect(screen.queryByText("page 6")).toBeNull();
  });
});

describe("ReaderBottomBar history", () => {
  it("marks no place when there is nowhere to go", () => {
    renderBar(vi.fn());
    expect(document.querySelector(".is-history")).toBeNull();
  });

  it("marks the place a jump left on the slider and goes there", () => {
    const marker = { position: 25, label: "Back to Page 3", onGo: vi.fn() };
    renderBar(vi.fn(), marker);

    const mark = screen.getByRole("button", { name: "Back to Page 3" });
    expect(mark.dataset.tooltip).toBe("Back to Page 3");
    expect(mark.style.getPropertyValue("--bookmark-position")).toBe("25%");
    fireEvent.click(mark);

    expect(marker.onGo).toHaveBeenCalledTimes(1);
  });
});
