import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ getReaderSettings: vi.fn(), saveReaderSettings: vi.fn() }));
vi.mock("../api", () => backend);
const readerEvents = vi.hoisted(() => ({ listeners: [] as Array<() => void> }));
vi.mock("../../../shared/api/events", () => ({
  onReaderSettingsChanged: (callback: () => void) => {
    readerEvents.listeners.push(callback);
    return () => {};
  },
}));

import { defaultReaderSettings } from "./epubContent";
import { loadReaderSettings, useEpubSettings } from "./useEpubSettings";

describe("useEpubSettings", () => {
  it("falls back to the defaults when the settings cannot be loaded", async () => {
    backend.getReaderSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(loadReaderSettings()).resolves.toBe(defaultReaderSettings);
    expect(warn).toHaveBeenCalled();
  });

  it("keeps the new font size when it cannot be saved", async () => {
    backend.saveReaderSettings.mockRejectedValue(new Error("disk full"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result } = renderHook(() => useEpubSettings(null, "single"));

    act(() => result.current.change({ epubFontScale: 120 }));

    expect(result.current.settings.epubFontScale).toBe(120);
    await waitFor(() => expect(warn).toHaveBeenCalled());
  });

  it("keeps the text size within its range", () => {
    backend.saveReaderSettings.mockResolvedValue(undefined);
    const { result } = renderHook(() => useEpubSettings(null, "single"));

    act(() => result.current.change({ epubFontScale: 999 }));
    expect(result.current.settings.epubFontScale).toBe(200);
    act(() => result.current.change({ epubFontScale: 1 }));
    expect(result.current.settings.epubFontScale).toBe(80);
  });

  it("follows text settings saved in another window", async () => {
    const saved = { ...defaultReaderSettings, epubFont: "serif" as const, epubFontScale: 140 };
    backend.getReaderSettings.mockResolvedValue(saved);
    const { result } = renderHook(() => useEpubSettings(null, "single"));

    act(() => readerEvents.listeners.forEach((listener) => listener()));

    await waitFor(() => expect(result.current.settings).toEqual(saved));
  });
});
