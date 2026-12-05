import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const bindings = vi.hoisted(() => ({
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  getPageLayoutSettings: vi.fn(),
  savePageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
  saveReaderBarsSettings: vi.fn(),
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice", () => ({
  GetAppearanceSettings: bindings.getAppearanceSettings,
  SaveAppearanceSettings: bindings.saveAppearanceSettings,
  GetLanguageSettings: bindings.getLanguageSettings,
  SaveLanguageSettings: bindings.saveLanguageSettings,
  GetPageLayoutSettings: bindings.getPageLayoutSettings,
  SavePageLayoutSettings: bindings.savePageLayoutSettings,
  GetReaderBarsSettings: bindings.getReaderBarsSettings,
  SaveReaderBarsSettings: bindings.saveReaderBarsSettings,
}));

import {
  getAppearanceSettings,
  getLanguageSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  saveAppearanceSettings,
  saveLanguageSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
} from "./settings";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("settings api", () => {
  it("delegates appearance settings through a typed theme contract", async () => {
    bindings.getAppearanceSettings.mockResolvedValue({ theme: "dark" });
    bindings.saveAppearanceSettings.mockResolvedValue({ theme: "system" });

    await expect(getAppearanceSettings()).resolves.toEqual({ theme: "dark" });
    await expect(saveAppearanceSettings("system")).resolves.toEqual({ theme: "system" });
    expect(bindings.saveAppearanceSettings).toHaveBeenCalledWith({ theme: "system" });
  });

  it("delegates language settings through a typed language contract", async () => {
    bindings.getLanguageSettings.mockResolvedValue({ language: "ja" });
    bindings.saveLanguageSettings.mockResolvedValue({ language: "en" });

    await expect(getLanguageSettings()).resolves.toEqual({ language: "ja" });
    await expect(saveLanguageSettings("en")).resolves.toEqual({ language: "en" });
    expect(bindings.saveLanguageSettings).toHaveBeenCalledWith({ language: "en" });
  });

  it("delegates the default page layout", async () => {
    bindings.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "spread" });
    bindings.savePageLayoutSettings.mockResolvedValue({ defaultLayout: "single" });

    await expect(getPageLayoutSettings()).resolves.toEqual({ defaultLayout: "spread" });
    await expect(savePageLayoutSettings("single")).resolves.toEqual({ defaultLayout: "single" });
    expect(bindings.savePageLayoutSettings).toHaveBeenCalledWith({ defaultLayout: "single" });
  });

  it("saves whether the reader bars show when a book opens", async () => {
    bindings.getReaderBarsSettings.mockResolvedValue({ showOnOpen: true });
    bindings.saveReaderBarsSettings.mockResolvedValue({ showOnOpen: false });

    await expect(getReaderBarsSettings()).resolves.toEqual({ showOnOpen: true });
    await expect(saveReaderBarsSettings(false)).resolves.toEqual({ showOnOpen: false });
    expect(bindings.saveReaderBarsSettings).toHaveBeenCalledWith({ showOnOpen: false });
  });
});
