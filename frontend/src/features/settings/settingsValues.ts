import {
  getAppearanceSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  getAccentSettings,
  getIconSettings,
  saveAppearanceSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
  saveAccentSettings,
  saveIconSettings,
  type AccentPreference,
  type IconPreference,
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

export async function loadAccent(): Promise<AccentPreference> {
  return (await getAccentSettings()).accent;
}

export async function saveAccent(accent: AccentPreference): Promise<AccentPreference> {
  return (await saveAccentSettings(accent)).accent;
}

export async function loadIcon(): Promise<IconPreference> {
  return (await getIconSettings()).icon;
}

export async function saveIcon(icon: IconPreference): Promise<IconPreference> {
  return (await saveIconSettings(icon)).icon;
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
