import {
  getAppearanceSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  getAccentSettings,
  saveAppearanceSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
  saveAccentSettings,
  type AccentPreference,
  type ThemePreference,
} from "../../shared/api/settings";
import type { PageLayout } from "../../shared/api/books";

// Each setting as a single value, for useSavedSetting.

export async function loadTheme(): Promise<ThemePreference> {
  return (await getAppearanceSettings()).theme;
}

export async function saveTheme(theme: ThemePreference): Promise<ThemePreference> {
  return (await saveAppearanceSettings(theme)).theme;
}

export async function loadAppIcon(): Promise<AccentPreference> {
  return (await getAccentSettings()).accent;
}

export async function saveAppIcon(icon: AccentPreference): Promise<AccentPreference> {
  return (await saveAccentSettings(icon)).accent;
}

export async function loadPageLayout(): Promise<PageLayout> {
  return (await getPageLayoutSettings()).defaultLayout;
}

export async function savePageLayout(layout: PageLayout): Promise<PageLayout> {
  return (await savePageLayoutSettings(layout)).defaultLayout;
}

export async function loadShowBars(): Promise<boolean> {
  return (await getReaderBarsSettings()).showOnOpen;
}

export async function saveShowBars(show: boolean): Promise<boolean> {
  return (await saveReaderBarsSettings(show)).showOnOpen;
}
