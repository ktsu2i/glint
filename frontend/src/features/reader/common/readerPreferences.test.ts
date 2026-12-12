import { describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getPageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
}));
vi.mock("../../../shared/api/settings", () => backend);

import { loadReaderPreferences } from "./readerPreferences";

describe("loadReaderPreferences", () => {
  it("loads whether the bars show on open and the default layout", async () => {
    backend.getReaderBarsSettings.mockResolvedValue({ showOnOpen: false });
    backend.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "spread" });

    await expect(loadReaderPreferences()).resolves.toEqual({
      showBarsOnOpen: false,
      defaultLayout: "spread",
    });
  });

  it("shows the bars and a single page when the settings cannot be loaded", async () => {
    backend.getReaderBarsSettings.mockRejectedValue(new Error("no settings"));
    backend.getPageLayoutSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(loadReaderPreferences()).resolves.toEqual({
      showBarsOnOpen: true,
      defaultLayout: "single",
    });
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
