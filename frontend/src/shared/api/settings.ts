import {
  GetAppearanceSettings,
  GetLanguageSettings,
  GetPDFSettings,
  SaveAppearanceSettings,
  SaveLanguageSettings,
  SavePDFSettings,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import type { PageLayout } from "./books";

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

type PdfSettings = {
  defaultLayout: PageLayout;
};

export async function getPdfSettings(): Promise<PdfSettings> {
  return (await GetPDFSettings()) as PdfSettings;
}

export async function savePdfSettings(defaultLayout: PageLayout): Promise<PdfSettings> {
  return (await SavePDFSettings({ defaultLayout })) as PdfSettings;
}
