import { createLoadedStore } from "../lib/loadedStore";
import {
  onAccentChanged,
  onAppearanceChanged,
  onIconChanged,
  onReadAloudChanged,
  onShortcutHintsChanged,
  onShortcutsChanged,
} from "./events";
import {
  getAccentSettings,
  getAppearanceSettings,
  getIconSettings,
  getReadAloudSettings,
  getShortcutBindings,
  getShortcutHintsShown,
  type AccentPreference,
  type IconPreference,
  type ReadAloudSettings,
  type ShortcutBindings,
  type ThemePreference,
} from "./settings";

// Settings that several windows show and change. Each follows the changes saved in the others.

export const themeStore = createLoadedStore<ThemePreference>({
  initial: "system",
  load: async () => (await getAppearanceSettings()).theme,
  follow: ({ set }) => onAppearanceChanged(set),
  onLoadError: (reason) => console.warn("Loading the appearance settings failed", reason),
});

export const accentStore = createLoadedStore<AccentPreference>({
  initial: "evergreen",
  load: async () => (await getAccentSettings()).accent,
  follow: ({ set }) => onAccentChanged(set),
  onLoadError: (reason) => console.warn("Loading the accent settings failed", reason),
});

export const iconStore = createLoadedStore<IconPreference>({
  initial: "evergreen",
  load: async () => (await getIconSettings()).icon,
  follow: ({ set }) => onIconChanged(set),
});

export const readAloudStore = createLoadedStore<ReadAloudSettings>({
  initial: { voice: "", japaneseVoice: "", rate: 1 },
  load: () => getReadAloudSettings(),
  follow: ({ set }) => onReadAloudChanged(set),
  onLoadError: (reason) => console.warn("Loading the read aloud settings failed", reason),
});

export const shortcutsStore = createLoadedStore<ShortcutBindings>({
  initial: {},
  load: () => getShortcutBindings(),
  follow: ({ set }) => onShortcutsChanged(set),
  onLoadError: (reason) => console.warn("Loading the keyboard shortcuts failed", reason),
});

export const shortcutHintsStore = createLoadedStore<boolean>({
  initial: true,
  load: () => getShortcutHintsShown(),
  follow: ({ set }) => onShortcutHintsChanged(set),
  onLoadError: (reason) => console.warn("Loading the shortcut hint setting failed", reason),
});
