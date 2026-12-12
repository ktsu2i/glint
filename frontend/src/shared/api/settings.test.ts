import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const bindings = vi.hoisted(() => ({
  getAccentSettings: vi.fn(),
  saveAccentSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  getPageLayoutSettings: vi.fn(),
  savePageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
  saveReaderBarsSettings: vi.fn(),
  getTintSettings: vi.fn(),
  saveTintSettings: vi.fn(),
  getReadAloudSettings: vi.fn(),
  saveReadAloudSettings: vi.fn(),
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice", () => ({
  GetAccentSettings: bindings.getAccentSettings,
  SaveAccentSettings: bindings.saveAccentSettings,
  GetAppearanceSettings: bindings.getAppearanceSettings,
  SaveAppearanceSettings: bindings.saveAppearanceSettings,
  GetLanguageSettings: bindings.getLanguageSettings,
  SaveLanguageSettings: bindings.saveLanguageSettings,
  GetPageLayoutSettings: bindings.getPageLayoutSettings,
  SavePageLayoutSettings: bindings.savePageLayoutSettings,
  GetReaderBarsSettings: bindings.getReaderBarsSettings,
  SaveReaderBarsSettings: bindings.saveReaderBarsSettings,
  GetTintSettings: bindings.getTintSettings,
  SaveTintSettings: bindings.saveTintSettings,
  GetReadAloudSettings: bindings.getReadAloudSettings,
  SaveReadAloudSettings: bindings.saveReadAloudSettings,
}));

import {
  getAccentSettings,
  getAppearanceSettings,
  getLanguageSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  saveAccentSettings,
  saveAppearanceSettings,
  saveLanguageSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
  getTintSettings,
  saveTintSettings,
  getReadAloudSettings,
  saveReadAloudSettings,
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

  it("delegates the accent color through a typed accent contract", async () => {
    bindings.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
    bindings.saveAccentSettings.mockResolvedValue({ accent: "ember" });

    await expect(getAccentSettings()).resolves.toEqual({ accent: "evergreen" });
    await expect(saveAccentSettings("ember")).resolves.toEqual({ accent: "ember" });
    expect(bindings.saveAccentSettings).toHaveBeenCalledWith({ accent: "ember" });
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

  it("loads and saves the background tint", async () => {
    bindings.getTintSettings.mockResolvedValue({ enabled: false });
    bindings.saveTintSettings.mockResolvedValue({ enabled: true });

    await expect(getTintSettings()).resolves.toEqual({ enabled: false });
    await expect(saveTintSettings(true)).resolves.toEqual({ enabled: true });
    expect(bindings.saveTintSettings).toHaveBeenCalledWith({ enabled: true });
  });

  it("loads and saves the read aloud settings", async () => {
    bindings.getReadAloudSettings.mockResolvedValue({ voice: "", rate: 1 });
    bindings.saveReadAloudSettings.mockResolvedValue({ voice: "Kyoko", rate: 1.5 });

    await expect(getReadAloudSettings()).resolves.toEqual({ voice: "", rate: 1 });
    await expect(saveReadAloudSettings({ voice: "Kyoko", rate: 1.5 })).resolves.toEqual({
      voice: "Kyoko",
      rate: 1.5,
    });
    expect(bindings.saveReadAloudSettings).toHaveBeenCalledWith({ voice: "Kyoko", rate: 1.5 });
  });
});
