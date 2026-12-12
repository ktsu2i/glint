import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getAccentSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  getTintSettings: vi.fn(),
}));
const accentEvents = vi.hoisted(() => ({
  listeners: [] as Array<(accent: string) => void>,
  tint: [] as Array<(enabled: boolean) => void>,
}));
vi.mock("../shared/api/settings", () => backend);
vi.mock("../shared/api/events", () => ({
  onAppearanceChanged: () => () => {},
  onTintChanged: (callback: (enabled: boolean) => void) => {
    accentEvents.tint.push(callback);
    return () => {};
  },
  onAccentChanged: (callback: (accent: string) => void) => {
    accentEvents.listeners.push(callback);
    return () => {
      accentEvents.listeners = accentEvents.listeners.filter((entry) => entry !== callback);
    };
  },
}));

import { I18nProvider } from "../shared/i18n/i18n";
import { useAppTheme } from "./useAppTheme";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  accentEvents.listeners = [];
  accentEvents.tint = [];
  backend.getTintSettings.mockResolvedValue({ enabled: false });
  backend.getAppearanceSettings.mockResolvedValue({ theme: "light" });
  backend.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
});

describe("useAppTheme", () => {
  it("applies the saved accent and follows later changes", async () => {
    backend.getAccentSettings.mockResolvedValue({ accent: "cobalt" });

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(document.documentElement.dataset.accent).toBe("cobalt"));
    act(() => accentEvents.listeners.forEach((listener) => listener("ember")));
    expect(document.documentElement.dataset.accent).toBe("ember");
  });

  it("warns when the accent cannot be loaded", async () => {
    backend.getAccentSettings.mockRejectedValue(new Error("no accent"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(warn).toHaveBeenCalledWith("no accent"));
  });

  it("keeps its accent when the accent arrives after unmount", async () => {
    let answer!: (settings: { accent: string }) => void;
    backend.getAccentSettings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { unmount } = renderHook(() => useAppTheme(), { wrapper });
    const before = document.documentElement.dataset.accent;
    unmount();

    answer({ accent: "graphite" });
    await Promise.resolve();

    expect(document.documentElement.dataset.accent).toBe(before);
  });

  it("warns when the appearance cannot be loaded", async () => {
    backend.getAppearanceSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(warn).toHaveBeenCalledWith("no settings"));
  });

  it("keeps its theme when the appearance arrives after unmount", async () => {
    let answer!: (settings: { theme: string }) => void;
    backend.getAppearanceSettings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { unmount } = renderHook(() => useAppTheme(), { wrapper });
    const before = document.documentElement.dataset.theme;
    unmount();

    answer({ theme: "dark" });
    await Promise.resolve();

    expect(document.documentElement.dataset.theme).toBe(before);
  });

  it("marks the saved background tint and follows later changes", async () => {
    backend.getTintSettings.mockResolvedValue({ enabled: true });

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(document.documentElement.dataset.tint).toBe("on"));
    act(() => accentEvents.tint.forEach((listener) => listener(false)));
    expect(document.documentElement.dataset.tint).toBe("off");
  });

  it("warns when the tint cannot be loaded and keeps it after unmount", async () => {
    backend.getTintSettings.mockRejectedValueOnce(new Error("no tint"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderHook(() => useAppTheme(), { wrapper });
    await waitFor(() => expect(warn).toHaveBeenCalledWith("no tint"));

    let answer!: (settings: { enabled: boolean }) => void;
    backend.getTintSettings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { unmount } = renderHook(() => useAppTheme(), { wrapper });
    const before = document.documentElement.dataset.tint;
    unmount();
    answer({ enabled: true });
    await Promise.resolve();
    expect(document.documentElement.dataset.tint).toBe(before);
  });
});
