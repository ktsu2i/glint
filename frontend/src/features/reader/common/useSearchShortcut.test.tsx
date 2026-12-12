import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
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
    const { result } = renderHook(() => useSearchShortcut(togglePanel));

    const event = keydown({ key: "F", ...modifier });
    expect(result.current(event)).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(togglePanel).toHaveBeenCalledWith("search");
  });

  it("ignores F without a modifier and other shortcuts", () => {
    const togglePanel = vi.fn();
    const { result } = renderHook(() => useSearchShortcut(togglePanel));

    for (const event of [keydown({ key: "f" }), keydown({ key: "g", metaKey: true })]) {
      expect(result.current(event)).toBe(false);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(togglePanel).not.toHaveBeenCalled();
  });
});
