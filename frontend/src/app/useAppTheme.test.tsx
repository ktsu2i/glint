import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ getAppearanceSettings: vi.fn() }));
vi.mock("../shared/api/settings", () => backend);

import { I18nProvider } from "../shared/i18n/i18n";
import { useAppTheme } from "./useAppTheme";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

describe("useAppTheme", () => {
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
});
