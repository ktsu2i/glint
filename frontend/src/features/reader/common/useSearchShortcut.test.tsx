import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { ReaderPanel } from "./ReaderTopBar";
import { useSearchShortcut } from "./useSearchShortcut";

function keydown(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent("keydown", { cancelable: true, ...init });
}

describe("useSearchShortcut", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it.each([{ metaKey: true }, { ctrlKey: true }])("toggles search on %o + F", (modifier) => {
    const togglePanel = vi.fn();
    const { result } = renderHook(() => useSearchShortcut(null, togglePanel, { current: null }));

    const event = keydown({ key: "F", ...modifier });
    expect(result.current(event)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(togglePanel).toHaveBeenCalledWith("search");
  });

  it("ignores F without a modifier and other shortcuts", () => {
    const togglePanel = vi.fn();
    const { result } = renderHook(() => useSearchShortcut(null, togglePanel, { current: null }));

    for (const event of [keydown({ key: "f" }), keydown({ key: "g", metaKey: true })]) {
      expect(result.current(event)).toBe(false);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(togglePanel).not.toHaveBeenCalled();
  });

  it("focuses the search input when the search panel opens", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    const input = document.createElement("input");
    document.body.append(input);
    const inputRef = { current: input };

    const { rerender } = renderHook(
      ({ panel }: { panel: ReaderPanel | null }) => useSearchShortcut(panel, vi.fn(), inputRef),
      { initialProps: { panel: "toc" } },
    );
    expect(document.activeElement).not.toBe(input);

    rerender({ panel: "search" });
    expect(document.activeElement).toBe(input);
  });
});
