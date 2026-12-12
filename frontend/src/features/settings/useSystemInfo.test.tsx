import { Suspense, type ReactNode } from "react";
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
import { loadAppInfo, useSystemInfo } from "./useSystemInfo";

function wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider initialLanguage="en">
      <Suspense fallback={null}>{children}</Suspense>
    </I18nProvider>
  );
}

describe("useSystemInfo", () => {
  it("waits for the app information and shows a failure to load it", async () => {
    feature.getAppInfo.mockRejectedValue(new Error("no info"));
    const appInfo = loadAppInfo();
    const { result } = await act(async () => renderHook(() => useSystemInfo(appInfo), { wrapper }));

    expect(result.current.error).toBe("no info");
    expect(result.current.info).toBeNull();
  });

  it("does not save the update setting without the app information", async () => {
    feature.getAppInfo.mockRejectedValue(new Error("no info"));
    const appInfo = loadAppInfo();
    const { result } = await act(async () => renderHook(() => useSystemInfo(appInfo), { wrapper }));

    await act(() => result.current.changeAutomaticChecks(false));

    expect(feature.saveAutomaticUpdateChecks).not.toHaveBeenCalled();
  });
});
