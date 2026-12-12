import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useTimeout } from "./useTimeout";

describe("useTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs only the latest callback after its delay", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result } = renderHook(() => useTimeout());

    result.current.start(first, 100);
    vi.advanceTimersByTime(50);
    result.current.start(second, 100);
    vi.advanceTimersByTime(100);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("drops the callback when cleared or unmounted", () => {
    const callback = vi.fn();
    const { result, unmount } = renderHook(() => useTimeout());

    result.current.start(callback, 100);
    result.current.clear();
    vi.advanceTimersByTime(100);

    result.current.start(callback, 100);
    unmount();
    vi.advanceTimersByTime(100);

    expect(callback).not.toHaveBeenCalled();
  });
});
