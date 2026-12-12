import {
  GetAccentSettings,
  GetAppearanceSettings,
  GetLanguageSettings,
  GetPageLayoutSettings,
  GetReaderBarsSettings,
  SaveAccentSettings,
  SaveAppearanceSettings,
  SaveLanguageSettings,
  SavePageLayoutSettings,
  SaveReaderBarsSettings,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import type { PageLayout } from "./books";

export type ThemePreference = "light" | "dark" | "system";

type AppearanceSettings = {
  theme: ThemePreference;
};

export type AccentPreference = "evergreen" | "violet" | "ember" | "cobalt" | "coral" | "graphite";

type AccentSettings = {
  accent: AccentPreference;
};

export type LanguagePreference = "en" | "ja";

type LanguageSettings = {
  language: LanguagePreference;
};

export async function getAppearanceSettings(): Promise<AppearanceSettings> {
  return (await GetAppearanceSettings()) as AppearanceSettings;
}

export async function saveAppearanceSettings(theme: ThemePreference): Promise<AppearanceSettings> {
  return (await SaveAppearanceSettings({ theme })) as AppearanceSettings;
}

export async function getAccentSettings(): Promise<AccentSettings> {
  return (await GetAccentSettings()) as AccentSettings;
}

export async function saveAccentSettings(accent: AccentPreference): Promise<AccentSettings> {
  return (await SaveAccentSettings({ accent })) as AccentSettings;
}

export async function getLanguageSettings(): Promise<LanguageSettings> {
  return (await GetLanguageSettings()) as LanguageSettings;
}

export async function saveLanguageSettings(
  language: LanguagePreference,
): Promise<LanguageSettings> {
  return (await SaveLanguageSettings({ language })) as LanguageSettings;
}

type PageLayoutSettings = {
  defaultLayout: PageLayout;
};

export async function getPageLayoutSettings(): Promise<PageLayoutSettings> {
  return (await GetPageLayoutSettings()) as PageLayoutSettings;
}

export async function savePageLayoutSettings(
  defaultLayout: PageLayout,
): Promise<PageLayoutSettings> {
  return (await SavePageLayoutSettings({ defaultLayout })) as PageLayoutSettings;
}

type ReaderBarsSettings = {
  showOnOpen: boolean;
};

export async function getReaderBarsSettings(): Promise<ReaderBarsSettings> {
  return GetReaderBarsSettings();
}

export async function saveReaderBarsSettings(showOnOpen: boolean): Promise<ReaderBarsSettings> {
  return SaveReaderBarsSettings({ showOnOpen });
}
