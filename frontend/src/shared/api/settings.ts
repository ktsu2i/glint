import {
  GetAccentSettings,
  GetAppearanceSettings,
  GetIconSettings,
  GetLanguageSettings,
  GetPageLayoutSettings,
  GetReadAloudSettings,
  GetReaderBarsSettings,
  SaveAccentSettings,
  SaveAppearanceSettings,
  SaveIconSettings,
  SaveLanguageSettings,
  SavePageLayoutSettings,
  SaveReadAloudSettings,
  SaveReaderBarsSettings,
} from "../../../bindings/github.com/ktsu2i/glint/internal/app/settingsservice";
import type { PageLayout } from "./books";

export type ThemePreference = "light" | "dark" | "system";

type AppearanceSettings = {
  theme: ThemePreference;
};

/** The color theme, named after its accent. */
export type AccentPreference = "evergreen" | "violet" | "ember" | "cobalt" | "coral" | "graphite";

type AccentSettings = {
  accent: AccentPreference;
};

/** An app icon from the gallery beyond the basic ones. */
type GalleryIcon =
  | "ajisai"
  | "aurora"
  | "autumn"
  | "candlelight"
  | "chocolate"
  | "clay-cobalt"
  | "clay-coral"
  | "clay-ember"
  | "clay-evergreen"
  | "clay-graphite"
  | "clay-violet"
  | "concrete"
  | "copper-foil"
  | "cork"
  | "cross-stitch"
  | "diamond"
  | "e-ink"
  | "emerald"
  | "forest"
  | "frost"
  | "gift"
  | "ginkgo"
  | "glass-cobalt"
  | "glass-coral"
  | "glass-ember"
  | "glass-evergreen"
  | "glass-graphite"
  | "glass-violet"
  | "glitch"
  | "gold-foil"
  | "gradient-cobalt"
  | "gradient-coral"
  | "gradient-ember"
  | "gradient-evergreen"
  | "gradient-graphite"
  | "gradient-violet"
  | "halftone"
  | "halloween"
  | "hanabi"
  | "holo"
  | "honey"
  | "isometric"
  | "jelly"
  | "knit"
  | "koinobori"
  | "lava"
  | "lcd"
  | "leather"
  | "letterpress"
  | "linocut"
  | "liquid-chrome"
  | "marble"
  | "matcha"
  | "mosaic"
  | "neon-cobalt"
  | "neon-coral"
  | "neon-ember"
  | "neon-evergreen"
  | "neon-graphite"
  | "neon-violet"
  | "new-leaves"
  | "new-year"
  | "obsidian"
  | "ocean"
  | "origami"
  | "outline"
  | "papercut"
  | "pixel"
  | "pop"
  | "porcelain"
  | "riso"
  | "ruby"
  | "sakura"
  | "sea-glass"
  | "silver-foil"
  | "snow"
  | "stained-glass"
  | "stitched"
  | "sumi"
  | "sunset"
  | "terminal"
  | "terrazzo"
  | "tsukimi"
  | "ume"
  | "vaporwave"
  | "velvet"
  | "walnut"
  | "watermelon"
  | "wireframe";

/**
 * The app icon. The basic ones are named after their accent: the dark tile, or the white
 * tile with -light. The rest come from the gallery.
 */
export type IconPreference = AccentPreference | `${AccentPreference}-light` | GalleryIcon;

type IconSettings = {
  icon: IconPreference;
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

export async function getIconSettings(): Promise<IconSettings> {
  return (await GetIconSettings()) as IconSettings;
}

export async function saveIconSettings(icon: IconPreference): Promise<IconSettings> {
  return (await SaveIconSettings({ icon })) as IconSettings;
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
