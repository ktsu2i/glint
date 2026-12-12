import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getAppearanceSettings: vi.fn(),
  getAccentSettings: vi.fn(),
}));
const themeEvents = vi.hoisted(() => ({
  listeners: [] as Array<(theme: string) => void>,
  accentListeners: [] as Array<(accent: string) => void>,
}));
vi.mock("../shared/api/settings", () => backend);
vi.mock("../shared/api/events", () => ({
  onAppearanceChanged: (callback: (theme: string) => void) => {
    themeEvents.listeners.push(callback);
    return () => {};
  },
  onAccentChanged: (callback: (accent: string) => void) => {
    themeEvents.accentListeners.push(callback);
    return () => {};
  },
}));

import { I18nProvider } from "../shared/i18n/i18n";
import { useAppTheme } from "./useAppTheme";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  themeEvents.listeners = [];
  themeEvents.accentListeners = [];
  backend.getAppearanceSettings.mockResolvedValue({ theme: "light" });
  backend.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
});

describe("useAppTheme", () => {
  it("applies the saved theme and follows later changes", async () => {
    backend.getAppearanceSettings.mockResolvedValue({ theme: "dark" });

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    act(() => themeEvents.listeners.forEach((listener) => listener("light")));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("applies the saved color theme and follows later changes", async () => {
    backend.getAccentSettings.mockResolvedValue({ accent: "violet" });

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() => expect(document.documentElement.dataset.accent).toBe("violet"));
    act(() => themeEvents.accentListeners.forEach((listener) => listener("coral")));
    expect(document.documentElement.dataset.accent).toBe("coral");
  });

  it("warns when the appearance cannot be loaded", async () => {
    backend.getAppearanceSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(
        "Loading the appearance settings failed",
        expect.any(Error),
      ),
    );
  });

  it("warns when the accent cannot be loaded", async () => {
    backend.getAccentSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderHook(() => useAppTheme(), { wrapper });

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith("Loading the accent settings failed", expect.any(Error)),
    );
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
});
