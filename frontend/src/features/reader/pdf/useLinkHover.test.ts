import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { closeDelayMilliseconds, openDelayMilliseconds, useLinkHover } from "./useLinkHover";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function advance(milliseconds: number) {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
}

describe("useLinkHover", () => {
  it("opens after the pointer rests on a link and closes after it leaves", () => {
    const { result } = renderHook(() => useLinkHover<string>());

    act(() => result.current.enter("a"));
    advance(openDelayMilliseconds - 1);
    expect(result.current.shown).toBeNull();
    advance(1);
    expect(result.current.shown).toBe("a");

    act(() => result.current.leave());
    advance(closeDelayMilliseconds);
    expect(result.current.shown).toBeNull();
  });

  it("stays open while the pointer moves into the preview, and closes at once on demand", () => {
    const { result } = renderHook(() => useLinkHover<string>());
    act(() => result.current.enter("a"));
    advance(openDelayMilliseconds);

    act(() => {
      result.current.leave();
      result.current.keep();
    });
    advance(closeDelayMilliseconds);
    expect(result.current.shown).toBe("a");

    act(() => result.current.close());
    expect(result.current.shown).toBeNull();
  });

  it("does not open for a link the pointer only passes over", () => {
    const { result, unmount } = renderHook(() => useLinkHover<string>());

    act(() => {
      result.current.enter("a");
      result.current.leave();
    });
    advance(openDelayMilliseconds);
    expect(result.current.shown).toBeNull();

    act(() => result.current.enter("b"));
    unmount();
    advance(openDelayMilliseconds);
  });
});
