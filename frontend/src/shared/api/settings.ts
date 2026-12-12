import {
  GetAccentSettings,
  GetAppearanceSettings,
  GetLanguageSettings,
  GetPageLayoutSettings,
  GetReadAloudSettings,
  GetReaderBarsSettings,
  GetTintSettings,
  SaveAccentSettings,
  SaveAppearanceSettings,
  SaveLanguageSettings,
  SavePageLayoutSettings,
  SaveReadAloudSettings,
  SaveReaderBarsSettings,
  SaveTintSettings,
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

type TintSettings = {
  enabled: boolean;
};

export async function getTintSettings(): Promise<TintSettings> {
  return GetTintSettings();
}

export async function saveTintSettings(enabled: boolean): Promise<TintSettings> {
  return SaveTintSettings({ enabled });
}

/** The speeds read aloud offers, as SpeechSynthesisUtterance rates. */
export const readAloudRates = [0.8, 1, 1.25, 1.5] as const;

export type ReadAloudSettings = {
  /** The voiceURI to read with; empty picks a voice for each passage's language. */
  voice: string;
  rate: number;
};

export async function getReadAloudSettings(): Promise<ReadAloudSettings> {
  return GetReadAloudSettings();
}

export async function saveReadAloudSettings(
  settings: ReadAloudSettings,
): Promise<ReadAloudSettings> {
  return SaveReadAloudSettings(settings);
}
