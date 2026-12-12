import { Clipboard } from "@wailsio/runtime";
import {
  GetLibrarySettings,
  GetMCPCommand,
  GetMCPSettings,
  GetReaderSettings,
  SaveLibrarySettings,
  SaveMCPSettings,
  SaveReaderSettings,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import {
  CheckForUpdates,
  GetAppInfo,
  SaveUpdateSettings,
  ShowDataDirectory,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/systemservice";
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

export type AppInfo = {
  version: string;
  /** Where the library lives, shortened with ~. */
  dataDirectory: string;
  /** False in builds that cannot update themselves. */
  updatesAvailable: boolean;
  automaticUpdateChecks: boolean;
};

export async function getAppInfo(): Promise<AppInfo> {
  return GetAppInfo();
}

export async function saveAutomaticUpdateChecks(enabled: boolean): Promise<boolean> {
  return (await SaveUpdateSettings({ automaticChecks: enabled })).automaticChecks;
}

export async function checkForUpdates(): Promise<void> {
  await CheckForUpdates();
}

export async function showDataDirectory(): Promise<void> {
  await ShowDataDirectory();
}

export type LibrarySortOrder = "recent" | "added" | "title" | "progress";

export async function getLibrarySortOrder(): Promise<LibrarySortOrder> {
  return (await GetLibrarySettings()).sortOrder as LibrarySortOrder;
}

export async function saveLibrarySortOrder(sortOrder: LibrarySortOrder): Promise<LibrarySortOrder> {
  return (await SaveLibrarySettings({ sortOrder })).sortOrder as LibrarySortOrder;
}

export type EpubFont = "original" | "serif" | "sans";
export type EpubSpacing = "narrow" | "normal" | "wide";

export type EpubTextSettings = {
  epubFontScale: number;
  epubFont: EpubFont;
  epubLineHeight: EpubSpacing;
  epubMargin: EpubSpacing;
};

export async function getEpubTextSettings(): Promise<EpubTextSettings> {
  return (await GetReaderSettings()) as EpubTextSettings;
}

export async function saveEpubTextSettings(settings: EpubTextSettings): Promise<EpubTextSettings> {
  return (await SaveReaderSettings(settings)) as EpubTextSettings;
}
