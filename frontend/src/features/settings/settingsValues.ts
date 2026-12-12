import {
  getPageLayoutSettings,
  getReaderBarsSettings,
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
import { createSettingStore } from "../../shared/lib/settingStore";
import {
  getEpubTextSettings,
  getLibrarySortOrder,
  type EpubTextSettings,
  type LibrarySortOrder,
} from "./api";

// Each setting as a single value, for useSavedSetting. The settings shared with other windows
// have their stores in shared/api/settingStores.ts.

export async function saveTheme(theme: ThemePreference): Promise<ThemePreference> {
  return (await saveAppearanceSettings(theme)).theme;
}

export async function saveAccent(accent: AccentPreference): Promise<AccentPreference> {
  return (await saveAccentSettings(accent)).accent;
}

export async function saveIcon(icon: IconPreference): Promise<IconPreference> {
  return (await saveIconSettings(icon)).icon;
}

export const pageLayoutStore = createSettingStore<PageLayout>({
  initial: "single",
  load: async () => (await getPageLayoutSettings()).defaultLayout,
});

export async function savePageLayout(layout: PageLayout): Promise<PageLayout> {
  return (await savePageLayoutSettings(layout)).defaultLayout;
}

export const showBarsStore = createSettingStore({
  initial: true,
  load: async () => (await getReaderBarsSettings()).showOnOpen,
});

export async function saveShowBars(show: boolean): Promise<boolean> {
  return (await saveReaderBarsSettings(show)).showOnOpen;
}

export const epubTextStore = createSettingStore<EpubTextSettings>({
  initial: {
    epubFontScale: 100,
    epubFont: "original",
    epubLineHeight: "normal",
    epubMargin: "normal",
  },
  load: getEpubTextSettings,
});

export const librarySortStore = createSettingStore<LibrarySortOrder>({
  initial: "recent",
  load: getLibrarySortOrder,
});
