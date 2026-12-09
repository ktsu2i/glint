import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { historyKey, useJumpHistory } from "./useJumpHistory";

type Place = { at: number };

const start: Place = { at: 1 };

function setup(initial: Place | null = start) {
  const go = vi.fn();
  const hook = renderHook(
    ({ current }: { current: Place | null }) =>
      useJumpHistory<Place>({ current, same: (a, b) => a.at === b.at, go }),
    { initialProps: { current: initial } },
  );
  const moveTo = (at: number) => hook.rerender({ current: { at } });
  const jump = (at: number, group?: string) => {
    act(() => hook.result.current.record(group));
    moveTo(at);
  };
  return { ...hook, go, moveTo, jump };
}

describe("useJumpHistory", () => {
  it("goes back to where a jump started and forward again", () => {
    const { result, go, moveTo, jump } = setup();

    jump(40);
    expect(result.current.back).toEqual({ at: 1 });
    expect(result.current.forward).toBeNull();

    act(() => result.current.goBack());
    expect(go).toHaveBeenLastCalledWith({ at: 1 });
    moveTo(1);
    expect(result.current.back).toBeNull();
    expect(result.current.forward).toEqual({ at: 40 });

    act(() => result.current.goForward());
    expect(go).toHaveBeenLastCalledWith({ at: 40 });
    moveTo(40);
    expect(result.current.back).toEqual({ at: 1 });
    expect(result.current.forward).toBeNull();
  });

  it("does not record page turns", () => {
    const { result, moveTo } = setup();

    moveTo(2);
    moveTo(3);

    expect(result.current.back).toBeNull();
  });

  it("keeps several jumps and drops the forward ones on a new jump", () => {
    const { result, moveTo, jump } = setup();
    jump(10);
    jump(20);
    act(() => result.current.goBack());
    moveTo(10);
    expect(result.current.back).toEqual({ at: 1 });
    expect(result.current.forward).toEqual({ at: 20 });

    jump(30);

    expect(result.current.back).toEqual({ at: 10 });
    expect(result.current.forward).toBeNull();
  });

  it("shares one entry among jumps of a group until the reader moves", () => {
    const { result, moveTo, jump } = setup();

    jump(10, "search");
    jump(20, "search");
    expect(result.current.back).toEqual({ at: 1 });
    act(() => result.current.goBack());
    moveTo(1);
    expect(result.current.back).toBeNull();

    jump(10, "search");
    moveTo(11);
    jump(20, "search");
    expect(result.current.back).toEqual({ at: 11 });
  });

  it("groups moves that arrive before the last jump has landed", () => {
    const { result, moveTo } = setup();

    act(() => result.current.record("slider"));
    act(() => result.current.record("slider"));
    moveTo(30);
    act(() => result.current.goBack());

    expect(result.current.back).toBeNull();
  });

  it("does not group jumps of different groups", () => {
    const { result, jump } = setup();

    jump(10, "toc");
    jump(20, "search");

    expect(result.current.back).toEqual({ at: 10 });
  });

  it("forgets a jump that ends where it started", () => {
    const { result, jump } = setup();

    jump(10, "slider");
    jump(1, "slider");

    expect(result.current.back).toBeNull();
  });

  it("records nothing before the book is ready", () => {
    const { result, go, rerender } = setup(null);

    act(() => result.current.record());
    rerender({ current: null });
    act(() => result.current.goBack());

    expect(result.current.back).toBeNull();
    expect(go).not.toHaveBeenCalled();
  });

  it("waits for a location before a recorded jump lands", () => {
    const { result, rerender, moveTo } = setup();

    act(() => result.current.record());
    rerender({ current: null });
    moveTo(5);

    expect(result.current.back).toEqual({ at: 1 });
  });

  it("goes nowhere without history", () => {
    const { result, go } = setup();

    act(() => result.current.goBack());
    act(() => result.current.goForward());

    expect(go).not.toHaveBeenCalled();
  });
});

function key(init: KeyboardEventInit) {
  return historyKey(new KeyboardEvent("keydown", init));
}

describe("historyKey", () => {
  it("reads ⌘[ as back and ⌘] as forward", () => {
    expect(key({ key: "[", metaKey: true })).toBe("back");
    expect(key({ key: "]", metaKey: true })).toBe("forward");
  });

  it("ignores other keys and modifiers", () => {
    expect(key({ key: "[" })).toBeNull();
    expect(key({ key: "p", metaKey: true })).toBeNull();
    expect(key({ key: "[", metaKey: true, shiftKey: true })).toBeNull();
    expect(key({ key: "[", metaKey: true, ctrlKey: true })).toBeNull();
    expect(key({ key: "[", metaKey: true, altKey: true })).toBeNull();
  });
});
