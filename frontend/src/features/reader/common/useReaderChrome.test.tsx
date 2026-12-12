import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ showWindowControls: vi.fn() }));
vi.mock("./windowControls", () => ({ showWindowControls: backend.showWindowControls }));

import { useReaderChrome } from "./useReaderChrome";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useReaderChrome", () => {
  it("shows the bars on open when the setting says so", () => {
    const { result } = renderHook(() => useReaderChrome({ panelOpen: false, showOnOpen: true }));

    expect(result.current.chromeShown).toBe(true);
    expect(backend.showWindowControls).toHaveBeenLastCalledWith(true);
  });

  it("keeps the bars hidden on open until the reader shows them", () => {
    const { result } = renderHook(() => useReaderChrome({ panelOpen: false, showOnOpen: false }));
    expect(result.current.chromeShown).toBe(false);
    expect(backend.showWindowControls).toHaveBeenLastCalledWith(false);

    act(() => result.current.setChromeVisible((current) => !current));
    expect(result.current.chromeShown).toBe(true);
  });

  it("shows the bars while a panel is open, and the window controls again on close", () => {
    const { result, unmount } = renderHook(() =>
      useReaderChrome({ panelOpen: true, showOnOpen: false }),
    );
    expect(result.current.chromeShown).toBe(true);

    unmount();
    expect(backend.showWindowControls).toHaveBeenLastCalledWith(true);
  });
});
