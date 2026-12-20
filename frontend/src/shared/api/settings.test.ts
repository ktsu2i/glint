import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const bindings = vi.hoisted(() => ({
  getAccentSettings: vi.fn(),
  saveAccentSettings: vi.fn(),
  getIconSettings: vi.fn(),
  saveIconSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  getPageLayoutSettings: vi.fn(),
  savePageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
  saveReaderBarsSettings: vi.fn(),
  getReadAloudSettings: vi.fn(),
  saveReadAloudSettings: vi.fn(),
  getShortcutSettings: vi.fn(),
  saveShortcutSettings: vi.fn(),
  getShortcutHintsSettings: vi.fn(),
  saveShortcutHintsSettings: vi.fn(),
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice", () => ({
  GetAccentSettings: bindings.getAccentSettings,
  SaveAccentSettings: bindings.saveAccentSettings,
  GetIconSettings: bindings.getIconSettings,
  SaveIconSettings: bindings.saveIconSettings,
  GetAppearanceSettings: bindings.getAppearanceSettings,
  SaveAppearanceSettings: bindings.saveAppearanceSettings,
  GetLanguageSettings: bindings.getLanguageSettings,
  SaveLanguageSettings: bindings.saveLanguageSettings,
  GetPageLayoutSettings: bindings.getPageLayoutSettings,
  SavePageLayoutSettings: bindings.savePageLayoutSettings,
  GetReaderBarsSettings: bindings.getReaderBarsSettings,
  SaveReaderBarsSettings: bindings.saveReaderBarsSettings,
  GetReadAloudSettings: bindings.getReadAloudSettings,
  SaveReadAloudSettings: bindings.saveReadAloudSettings,
  GetShortcutSettings: bindings.getShortcutSettings,
  SaveShortcutSettings: bindings.saveShortcutSettings,
  GetShortcutHintsSettings: bindings.getShortcutHintsSettings,
  SaveShortcutHintsSettings: bindings.saveShortcutHintsSettings,
}));

import {
  getShortcutBindings,
  getShortcutHintsShown,
  saveShortcutBindings,
  saveShortcutHintsShown,
  toShortcutBindings,
  getAccentSettings,
  getAppearanceSettings,
  getIconSettings,
  getLanguageSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  saveAccentSettings,
  saveAppearanceSettings,
  saveIconSettings,
  saveLanguageSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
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

  it("delegates the app icon through a typed icon contract", async () => {
    bindings.getIconSettings.mockResolvedValue({ icon: "evergreen" });
    bindings.saveIconSettings.mockResolvedValue({ icon: "coral" });

    await expect(getIconSettings()).resolves.toEqual({ icon: "evergreen" });
    await expect(saveIconSettings("coral")).resolves.toEqual({ icon: "coral" });
    expect(bindings.saveIconSettings).toHaveBeenCalledWith({ icon: "coral" });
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

  it("loads and saves the read aloud settings", async () => {
    bindings.getReadAloudSettings.mockResolvedValue({ voice: "", japaneseVoice: "", rate: 1 });
    bindings.saveReadAloudSettings.mockResolvedValue({
      voice: "Kyoko",
      japaneseVoice: "",
      rate: 1.5,
    });

    await expect(getReadAloudSettings()).resolves.toEqual({
      voice: "",
      japaneseVoice: "",
      rate: 1,
    });
    await expect(
      saveReadAloudSettings({ voice: "Kyoko", japaneseVoice: "", rate: 1.5 }),
    ).resolves.toEqual({
      voice: "Kyoko",
      japaneseVoice: "",
      rate: 1.5,
    });
    expect(bindings.saveReadAloudSettings).toHaveBeenCalledWith({
      voice: "Kyoko",
      japaneseVoice: "",
      rate: 1.5,
    });
  });
});

describe("shortcut settings", () => {
  it("reads the saved keys", async () => {
    bindings.getShortcutSettings.mockResolvedValue({
      bindings: { "reader.nextPage": "Space", "library.addBook": "" },
    });
    await expect(getShortcutBindings()).resolves.toEqual({
      "reader.nextPage": "Space",
      "library.addBook": "",
    });

    bindings.getShortcutSettings.mockResolvedValue({ bindings: null });
    await expect(getShortcutBindings()).resolves.toEqual({});
  });

  it("saves the keys and returns what was saved", async () => {
    bindings.saveShortcutSettings.mockResolvedValue({ bindings: { "reader.back": "Mod+J" } });

    await expect(saveShortcutBindings({ "reader.back": "Mod+J" })).resolves.toEqual({
      "reader.back": "Mod+J",
    });
    expect(bindings.saveShortcutSettings).toHaveBeenCalledWith({
      bindings: { "reader.back": "Mod+J" },
    });
  });

  it("loads and saves whether buttons show their keys", async () => {
    bindings.getShortcutHintsSettings.mockResolvedValue({ show: true });
    bindings.saveShortcutHintsSettings.mockResolvedValue({ show: false });

    await expect(getShortcutHintsShown()).resolves.toBe(true);
    await expect(saveShortcutHintsShown(false)).resolves.toBe(false);
    expect(bindings.saveShortcutHintsSettings).toHaveBeenCalledWith({ show: false });
  });

  it("drops anything that is not a key", () => {
    expect(toShortcutBindings({ a: "X", b: ["Y"], c: null })).toEqual({ a: "X" });
    expect(toShortcutBindings(undefined)).toEqual({});
  });
});
