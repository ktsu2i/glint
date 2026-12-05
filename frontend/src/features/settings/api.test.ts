import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const bindings = vi.hoisted(() => ({
  getMCPCommand: vi.fn(),
  getMCPSettings: vi.fn(),
  saveMCPSettings: vi.fn(),
  setText: vi.fn(),
}));

vi.mock("../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice", () => ({
  GetMCPCommand: bindings.getMCPCommand,
  GetMCPSettings: bindings.getMCPSettings,
  SaveMCPSettings: bindings.saveMCPSettings,
}));
vi.mock("@wailsio/runtime", () => ({ Clipboard: { SetText: bindings.setText } }));

import { copyText, getMcpCommand, getMcpSettings, saveMcpSettings } from "./api";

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
});
