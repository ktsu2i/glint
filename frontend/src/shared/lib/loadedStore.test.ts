import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { createLoadedStore, useLoadedStore } from "./loadedStore";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

describe("createLoadedStore", () => {
  it("loads once for every reader on screen and shares the value", async () => {
    const load = vi.fn(async () => "dark");
    const store = createLoadedStore({ initial: "system", load });

    const first = renderHook(() => useLoadedStore(store));
    const second = renderHook(() => useLoadedStore(store));
    expect(first.result.current).toEqual({
      value: "system",
      loading: true,
      loadFailure: undefined,
    });

    await waitFor(() => expect(first.result.current.value).toBe("dark"));
    expect(second.result.current.value).toBe("dark");
    expect(first.result.current.loading).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);

    act(() => store.set("light"));
    expect(first.result.current.value).toBe("light");
    expect(second.result.current.value).toBe("light");
  });

  it("keeps a value set while the load was on its way", async () => {
    const loaded = deferred<string>();
    const store = createLoadedStore({ initial: "recent", load: () => loaded.promise });
    const { result } = renderHook(() => useLoadedStore(store));

    act(() => store.set("title"));
    await act(async () => loaded.resolve("added"));

    expect(result.current.value).toBe("title");
  });

  it("ignores a load that fails after a value was set", async () => {
    const loaded = deferred<string>();
    const onLoadError = vi.fn();
    const store = createLoadedStore({
      initial: "recent",
      load: () => loaded.promise,
      onLoadError,
    });
    const { result } = renderHook(() => useLoadedStore(store));

    act(() => store.set("title"));
    await act(async () => loaded.reject(new Error("offline")));

    expect(result.current).toEqual({ value: "title", loading: false, loadFailure: undefined });
    expect(onLoadError).not.toHaveBeenCalled();
  });

  it("follows changes from elsewhere and loads again when asked", async () => {
    let changes!: { set: (value: string) => void; reload: () => void };
    const stop = vi.fn();
    const load = vi.fn().mockResolvedValueOnce("a").mockResolvedValueOnce("c");
    const store = createLoadedStore<string>({
      initial: "",
      load,
      follow: (given) => {
        changes = given;
        return stop;
      },
    });
    const { result, unmount } = renderHook(() => useLoadedStore(store));
    await waitFor(() => expect(result.current.value).toBe("a"));

    act(() => changes.set("b"));
    expect(result.current.value).toBe("b");

    act(() => changes.reload());
    await waitFor(() => expect(result.current.value).toBe("c"));

    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("keeps the value and reports why a load failed", async () => {
    const onLoadError = vi.fn();
    const failure = new Error("offline");
    const store = createLoadedStore({
      initial: "system",
      load: () => Promise.reject(failure),
      onLoadError,
    });
    const { result } = renderHook(() => useLoadedStore(store));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({ value: "system", loading: false, loadFailure: failure });
    expect(onLoadError).toHaveBeenCalledWith(failure);

    act(() => store.set("dark"));
    expect(result.current.loadFailure).toBeUndefined();
  });

  it("reports a failed load without a handler too", async () => {
    const store = createLoadedStore({
      initial: 1,
      load: () => Promise.reject(new Error("offline")),
    });
    const { result } = renderHook(() => useLoadedStore(store));

    await waitFor(() => expect(result.current.loadFailure).toBeInstanceOf(Error));
  });

  it("forgets the value when the last reader goes, and drops a load still on its way", async () => {
    const first = deferred<string>();
    const load = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce("again");
    const store = createLoadedStore({ initial: "initial", load });

    const before = renderHook(() => useLoadedStore(store));
    before.unmount();
    await act(async () => first.resolve("late"));
    expect(store.getSnapshot()).toEqual({
      value: "initial",
      loading: true,
      loadFailure: undefined,
    });

    const after = renderHook(() => useLoadedStore(store));
    await waitFor(() => expect(after.result.current.value).toBe("again"));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("loads again only while something reads it", async () => {
    const load = vi.fn<() => Promise<string>>().mockResolvedValue("loaded");
    const store = createLoadedStore({ initial: "initial", load });

    await store.reload();
    expect(load).not.toHaveBeenCalled();

    const { result } = renderHook(() => useLoadedStore(store));
    await waitFor(() => expect(result.current.value).toBe("loaded"));
    load.mockResolvedValue("again");
    await act(() => store.reload());

    expect(result.current.value).toBe("again");
    expect(load).toHaveBeenCalledTimes(2);
  });
});
