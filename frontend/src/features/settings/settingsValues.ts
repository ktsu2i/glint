import {
  getAppearanceSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  getTintSettings,
  saveAppearanceSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
  saveTintSettings,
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

export async function loadTint(): Promise<boolean> {
  return (await getTintSettings()).enabled;
}

export async function saveTint(enabled: boolean): Promise<boolean> {
  return (await saveTintSettings(enabled)).enabled;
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
