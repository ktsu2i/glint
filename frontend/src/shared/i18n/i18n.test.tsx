import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
}));
vi.mock("../api/settings", () => backend);
vi.mock("../api/events", () => ({ onLanguageChanged: () => () => {} }));

import { I18nProvider, resources, useLanguageSettings } from "./i18n";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider>{children}</I18nProvider>;
}

function pending<T>() {
  let settle!: { resolve: (value: T) => void; reject: (reason: unknown) => void };
  const promise = new Promise<T>((resolve, reject) => {
    settle = { resolve, reject };
  });
  return { promise, ...settle };
}

beforeEach(() => {
  backend.getLanguageSettings.mockReset();
  backend.saveLanguageSettings.mockReset();
});

describe("I18nProvider", () => {
  it("shows a translated error when the language cannot be loaded", async () => {
    backend.getLanguageSettings.mockRejectedValue("unreadable");
    const { result } = renderHook(() => useLanguageSettings(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(resources.en.translation["error.loadLanguage"]);
  });

  it.each([
    ["loaded", (answer: ReturnType<typeof pending>) => answer.resolve({ language: "ja" })],
    ["failed", (answer: ReturnType<typeof pending>) => answer.reject(new Error("late"))],
  ])("ignores a language %s after unmount", async (_, settle) => {
    const answer = pending();
    backend.getLanguageSettings.mockReturnValue(answer.promise);
    const { result, unmount } = renderHook(() => useLanguageSettings(), { wrapper });
    unmount();

    await act(async () => settle(answer));

    expect(result.current).toMatchObject({ language: "en", loading: true, error: "" });
  });

  it("does not save the language that is already chosen", async () => {
    backend.getLanguageSettings.mockResolvedValue({ language: "en" });
    const { result } = renderHook(() => useLanguageSettings(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.changeLanguage("en"));

    expect(backend.saveLanguageSettings).not.toHaveBeenCalled();
  });
});

describe("useLanguageSettings", () => {
  it("does nothing outside a provider", async () => {
    const { result } = renderHook(() => useLanguageSettings());

    await expect(result.current.changeLanguage("ja")).resolves.toBeUndefined();
    expect(result.current.language).toBe("en");
  });
});
