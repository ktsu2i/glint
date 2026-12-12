import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

const feature = vi.hoisted(() => ({
  getAppInfo: vi.fn(),
  saveAutomaticUpdateChecks: vi.fn(),
  checkForUpdates: vi.fn(),
  showDataDirectory: vi.fn(),
}));
vi.mock("./api", () => feature);

import { I18nProvider } from "../../shared/i18n/i18n";
import { useSystemInfo } from "./useSystemInfo";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

describe("useSystemInfo", () => {
  it("ignores app information that arrives after unmount", async () => {
    let answer!: (info: unknown) => void;
    let fail!: (reason: unknown) => void;
    feature.getAppInfo
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        }),
      )
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          fail = reject;
        }),
      );
    const loaded = renderHook(() => useSystemInfo(), { wrapper });
    const failed = renderHook(() => useSystemInfo(), { wrapper });
    loaded.unmount();
    failed.unmount();

    await act(async () => {
      answer({ version: "1" });
      fail(new Error("late"));
    });

    expect(loaded.result.current.info).toBeNull();
    expect(failed.result.current.error).toBe("");
  });

  it("does not save the update setting before the app information loads", async () => {
    feature.getAppInfo.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useSystemInfo(), { wrapper });

    await act(() => result.current.changeAutomaticChecks(false));

    expect(feature.saveAutomaticUpdateChecks).not.toHaveBeenCalled();
  });
});
