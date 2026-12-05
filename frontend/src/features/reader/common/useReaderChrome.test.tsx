import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getReaderBarsSettings: vi.fn(),
  showWindowControls: vi.fn(),
}));
vi.mock("../../../shared/api/settings", () => ({
  getReaderBarsSettings: backend.getReaderBarsSettings,
}));
vi.mock("./windowControls", () => ({ showWindowControls: backend.showWindowControls }));

import { useReaderChrome } from "./useReaderChrome";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useReaderChrome", () => {
  it("shows the bars on open by default", async () => {
    backend.getReaderBarsSettings.mockResolvedValue({ showOnOpen: true });
    const { result } = renderHook(() => useReaderChrome({ panelOpen: false }));

    expect(result.current.chromeShown).toBe(false);
    await waitFor(() => expect(result.current.chromeShown).toBe(true));
    expect(backend.showWindowControls).toHaveBeenLastCalledWith(true);
  });

  it("keeps the bars hidden on open when the setting says so", async () => {
    backend.getReaderBarsSettings.mockResolvedValue({ showOnOpen: false });
    const { result } = renderHook(() => useReaderChrome({ panelOpen: false }));

    await waitFor(() => expect(backend.getReaderBarsSettings).toHaveBeenCalled());
    await act(async () => {});
    expect(result.current.chromeShown).toBe(false);
    expect(backend.showWindowControls).toHaveBeenLastCalledWith(false);

    act(() => result.current.setChromeVisible((current) => !current));
    expect(result.current.chromeShown).toBe(true);
  });

  it("shows the bars when the setting cannot be loaded", async () => {
    backend.getReaderBarsSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result } = renderHook(() => useReaderChrome({ panelOpen: false }));

    await waitFor(() => expect(result.current.chromeShown).toBe(true));
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("keeps a toggle made before the setting arrives", async () => {
    let answer!: (settings: { showOnOpen: boolean }) => void;
    backend.getReaderBarsSettings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result } = renderHook(() => useReaderChrome({ panelOpen: false }));

    act(() => result.current.setChromeVisible((current) => !current));
    expect(result.current.chromeShown).toBe(true);
    await act(async () => answer({ showOnOpen: false }));
    expect(result.current.chromeShown).toBe(true);
  });

  it("ignores a setting that arrives after unmount", async () => {
    let answer!: (settings: { showOnOpen: boolean }) => void;
    backend.getReaderBarsSettings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = renderHook(() => useReaderChrome({ panelOpen: false }));

    unmount();
    await act(async () => answer({ showOnOpen: true }));

    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("shows the bars while a panel is open", () => {
    backend.getReaderBarsSettings.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useReaderChrome({ panelOpen: true }));

    expect(result.current.chromeShown).toBe(true);
  });
});
