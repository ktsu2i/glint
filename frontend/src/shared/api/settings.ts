import {
  GetAppearanceSettings,
  GetLanguageSettings,
  GetPageLayoutDefaults,
  SaveAppearanceSettings,
  SaveLanguageSettings,
  SaveDefaultPageLayout,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import type { BookFormat, PageLayout } from "./books";

export type ThemePreference = "light" | "dark" | "system";

type AppearanceSettings = {
  theme: ThemePreference;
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

export async function getLanguageSettings(): Promise<LanguageSettings> {
  return (await GetLanguageSettings()) as LanguageSettings;
}

export async function saveLanguageSettings(
  language: LanguagePreference,
): Promise<LanguageSettings> {
  return (await SaveLanguageSettings({ language })) as LanguageSettings;
}

export type PageLayoutDefaults = Record<BookFormat, PageLayout>;

export async function getPageLayoutDefaults(): Promise<PageLayoutDefaults> {
  return (await GetPageLayoutDefaults()) as PageLayoutDefaults;
}

export async function saveDefaultPageLayout(
  format: BookFormat,
  layout: PageLayout,
): Promise<PageLayoutDefaults> {
  return (await SaveDefaultPageLayout(format, layout)) as PageLayoutDefaults;
}
