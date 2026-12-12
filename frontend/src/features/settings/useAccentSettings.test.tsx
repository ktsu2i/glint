import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getAccentSettings: vi.fn(),
  saveAccentSettings: vi.fn(),
}));
const accentEvents = vi.hoisted(() => ({
  listeners: [] as Array<(accent: string) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("../../shared/api/events", () => ({
  onAccentChanged: (callback: (accent: string) => void) => {
    accentEvents.listeners.push(callback);
    return () => {
      accentEvents.listeners = accentEvents.listeners.filter((entry) => entry !== callback);
    };
  },
}));

import { I18nProvider } from "../../shared/i18n/i18n";
import { useAccentSettings } from "./useAccentSettings";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

beforeEach(() => {
  vi.clearAllMocks();
  accentEvents.listeners = [];
  delete document.documentElement.dataset.accent;
  backend.getAccentSettings.mockResolvedValue({ accent: "violet" });
  backend.saveAccentSettings.mockImplementation(async (accent: string) => ({ accent }));
});

describe("useAccentSettings", () => {
  it("starts on evergreen, then restores and applies the saved accent", async () => {
    const { result } = renderHook(() => useAccentSettings(), { wrapper });
    expect(result.current.accent).toBe("evergreen");
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.accent).toBe("violet");
    expect(document.documentElement.dataset.accent).toBe("violet");
  });

  it("saves a new accent and ignores the current one", async () => {
    const { result } = renderHook(() => useAccentSettings(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.changeAccent("violet"));
    expect(backend.saveAccentSettings).not.toHaveBeenCalled();

    await act(() => result.current.changeAccent("graphite"));
    expect(backend.saveAccentSettings).toHaveBeenCalledWith("graphite");
    expect(result.current.accent).toBe("graphite");
    expect(result.current.saving).toBe(false);
    expect(document.documentElement.dataset.accent).toBe("graphite");
  });

  it("rolls back and explains a failed save", async () => {
    backend.saveAccentSettings.mockRejectedValue(undefined);
    const { result } = renderHook(() => useAccentSettings(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.changeAccent("cobalt"));

    expect(result.current.accent).toBe("violet");
    expect(result.current.error).toBe("Could not save appearance settings.");
  });

  it("explains a failed load", async () => {
    backend.getAccentSettings.mockRejectedValue(new Error("no settings"));
    const { result } = renderHook(() => useAccentSettings(), { wrapper });

    await waitFor(() => expect(result.current.error).toBe("no settings"));
    expect(result.current.loading).toBe(false);
    expect(result.current.accent).toBe("evergreen");
  });

  it("follows an accent saved in another window", async () => {
    const { result } = renderHook(() => useAccentSettings(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => accentEvents.listeners.forEach((listener) => listener("coral")));

    expect(result.current.accent).toBe("coral");
  });

  it("ignores a load or failure that arrives after unmount", async () => {
    let answer!: (settings: { accent: string }) => void;
    backend.getAccentSettings.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const first = renderHook(() => useAccentSettings(), { wrapper });
    first.unmount();
    answer({ accent: "ember" });
    await Promise.resolve();
    expect(document.documentElement.dataset.accent).toBe("evergreen");

    let fail!: (reason: unknown) => void;
    backend.getAccentSettings.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    const second = renderHook(() => useAccentSettings(), { wrapper });
    second.unmount();
    fail(new Error("too late"));
    await Promise.resolve();
    expect(document.documentElement.dataset.accent).toBe("evergreen");
  });
});
