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
import { createLoadedStore } from "../../shared/lib/loadedStore";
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

export const pageLayoutStore = createLoadedStore<PageLayout>({
  initial: "single",
  load: async () => (await getPageLayoutSettings()).defaultLayout,
});

export async function savePageLayout(layout: PageLayout): Promise<PageLayout> {
  return (await savePageLayoutSettings(layout)).defaultLayout;
}

export const showBarsStore = createLoadedStore({
  initial: true,
  load: async () => (await getReaderBarsSettings()).showOnOpen,
});

export async function saveShowBars(show: boolean): Promise<boolean> {
  return (await saveReaderBarsSettings(show)).showOnOpen;
}

export const epubTextStore = createLoadedStore<EpubTextSettings>({
  initial: {
    epubFontScale: 100,
    epubFont: "original",
    epubLineHeight: "normal",
    epubMargin: "normal",
  },
  load: getEpubTextSettings,
});

export const librarySortStore = createLoadedStore<LibrarySortOrder>({
  initial: "recent",
  load: getLibrarySortOrder,
});
