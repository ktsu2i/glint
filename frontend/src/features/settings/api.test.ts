import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const bindings = vi.hoisted(() => ({
  getMCPCommand: vi.fn(),
  getMCPSettings: vi.fn(),
  saveMCPSettings: vi.fn(),
  setText: vi.fn(),
  getLibrarySettings: vi.fn(),
  saveLibrarySettings: vi.fn(),
  getReaderSettings: vi.fn(),
  saveReaderSettings: vi.fn(),
  getAppInfo: vi.fn(),
  saveUpdateSettings: vi.fn(),
  checkForUpdates: vi.fn(),
  showDataDirectory: vi.fn(),
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice", () => ({
  GetMCPCommand: bindings.getMCPCommand,
  GetMCPSettings: bindings.getMCPSettings,
  SaveMCPSettings: bindings.saveMCPSettings,
  GetLibrarySettings: bindings.getLibrarySettings,
  SaveLibrarySettings: bindings.saveLibrarySettings,
  GetReaderSettings: bindings.getReaderSettings,
  SaveReaderSettings: bindings.saveReaderSettings,
}));
vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/systemservice", () => ({
  GetAppInfo: bindings.getAppInfo,
  SaveUpdateSettings: bindings.saveUpdateSettings,
  CheckForUpdates: bindings.checkForUpdates,
  ShowDataDirectory: bindings.showDataDirectory,
}));
vi.mock("@wailsio/runtime", () => ({ Clipboard: { SetText: bindings.setText } }));

import {
  checkForUpdates,
  copyText,
  getAppInfo,
  getEpubTextSettings,
  getLibrarySortOrder,
  getMcpCommand,
  getMcpSettings,
  saveAutomaticUpdateChecks,
  saveEpubTextSettings,
  saveLibrarySortOrder,
  saveMcpSettings,
  showDataDirectory,
} from "./api";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("settings feature api", () => {
  it("loads and saves the MCP access setting", async () => {
    bindings.getMCPSettings.mockResolvedValue({ enabled: false });
    bindings.saveMCPSettings.mockResolvedValue({ enabled: true });

    await expect(getMcpSettings()).resolves.toEqual({ enabled: false });
    await expect(saveMcpSettings(true)).resolves.toEqual({ enabled: true });
    expect(bindings.saveMCPSettings).toHaveBeenCalledWith({ enabled: true });
  });

  it("loads the MCP command and turns null args into an empty list", async () => {
    bindings.getMCPCommand.mockResolvedValueOnce({ path: "/Glint", args: ["mcp"] });
    await expect(getMcpCommand()).resolves.toEqual({ path: "/Glint", args: ["mcp"] });

    bindings.getMCPCommand.mockResolvedValueOnce({ path: "/Glint", args: null });
    await expect(getMcpCommand()).resolves.toEqual({ path: "/Glint", args: [] });
  });

  it("copies text through the Wails clipboard", async () => {
    bindings.setText.mockResolvedValue(true);
    await copyText("hello");
    expect(bindings.setText).toHaveBeenCalledWith("hello");
  });

  it("reads app information and drives the updater and data folder", async () => {
    const info = {
      version: "0.10.0",
      dataDirectory: "~/Glint",
      updatesAvailable: true,
      automaticUpdateChecks: true,
    };
    bindings.getAppInfo.mockResolvedValue(info);
    bindings.saveUpdateSettings.mockResolvedValue({ automaticChecks: false });

    await expect(getAppInfo()).resolves.toEqual(info);
    await expect(saveAutomaticUpdateChecks(false)).resolves.toBe(false);
    expect(bindings.saveUpdateSettings).toHaveBeenCalledWith({ automaticChecks: false });
    await checkForUpdates();
    await showDataDirectory();
    expect(bindings.checkForUpdates).toHaveBeenCalledOnce();
    expect(bindings.showDataDirectory).toHaveBeenCalledOnce();
  });

  it("loads and saves the library sort order and the EPUB text settings", async () => {
    const text = {
      epubFontScale: 120,
      epubFont: "serif",
      epubLineHeight: "wide",
      epubMargin: "normal",
    };
    bindings.getLibrarySettings.mockResolvedValue({ sortOrder: "title" });
    bindings.saveLibrarySettings.mockResolvedValue({ sortOrder: "added" });
    bindings.getReaderSettings.mockResolvedValue(text);
    bindings.saveReaderSettings.mockResolvedValue(text);

    await expect(getLibrarySortOrder()).resolves.toBe("title");
    await expect(saveLibrarySortOrder("added")).resolves.toBe("added");
    expect(bindings.saveLibrarySettings).toHaveBeenCalledWith({ sortOrder: "added" });
    await expect(getEpubTextSettings()).resolves.toEqual(text);
    await expect(saveEpubTextSettings(text as never)).resolves.toEqual(text);
    expect(bindings.saveReaderSettings).toHaveBeenCalledWith(text);
  });
});
