import { Clipboard } from "@wailsio/runtime";
import {
  GetMCPCommand,
  GetMCPSettings,
  SaveMCPSettings,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import type { McpCommand } from "./mcpSnippets";

type McpSettings = {
  enabled: boolean;
};

export async function getMcpSettings(): Promise<McpSettings> {
  return GetMCPSettings();
}

export async function saveMcpSettings(enabled: boolean): Promise<McpSettings> {
  return SaveMCPSettings({ enabled });
}

export async function getMcpCommand(): Promise<McpCommand> {
  const command = await GetMCPCommand();
  return { path: command.path, args: command.args ?? [] };
}

export async function copyText(text: string): Promise<void> {
  await Clipboard.SetText(text);
}
