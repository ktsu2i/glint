import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useEventListener } from "./useEventListener";

describe("useEventListener", () => {
  it("calls the latest listener until unmounted", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ listener }) => useEventListener(window, "keydown", listener),
      { initialProps: { listener: first } },
    );

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(first).toHaveBeenCalledTimes(1);

    rerender({ listener: second });
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "b" }));
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith(expect.objectContaining({ key: "b" }), window);

    unmount();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "c" }));
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("listens to nothing without a target and follows a new one", () => {
    const listener = vi.fn();
    const element = document.createElement("div");
    const addEventListener = vi.spyOn(element, "addEventListener");
    const initialProps: { target: HTMLElement | null } = { target: null };
    const { rerender } = renderHook(
      ({ target }) => useEventListener(target, "wheel", listener, { passive: true }),
      { initialProps },
    );

    element.dispatchEvent(new WheelEvent("wheel"));
    expect(listener).not.toHaveBeenCalled();

    rerender({ target: element });
    element.dispatchEvent(new WheelEvent("wheel"));
    expect(listener).toHaveBeenCalledWith(expect.any(WheelEvent), element);
    expect(addEventListener).toHaveBeenCalledWith("wheel", expect.any(Function), {
      passive: true,
    });
  });
});
