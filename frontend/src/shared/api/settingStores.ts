import { createSettingStore } from "../lib/settingStore";
import { onAccentChanged, onAppearanceChanged, onIconChanged, onReadAloudChanged } from "./events";
import {
  getAccentSettings,
  getAppearanceSettings,
  getIconSettings,
  getReadAloudSettings,
  type AccentPreference,
  type IconPreference,
  type ReadAloudSettings,
  type ThemePreference,
} from "./settings";

// Settings that several windows show and change. Each follows the changes saved in the others.

export const themeStore = createSettingStore<ThemePreference>({
  initial: "system",
  load: async () => (await getAppearanceSettings()).theme,
  follow: ({ set }) => onAppearanceChanged(set),
  onLoadError: (reason) => console.warn("Loading the appearance settings failed", reason),
});

export const accentStore = createSettingStore<AccentPreference>({
  initial: "evergreen",
  load: async () => (await getAccentSettings()).accent,
  follow: ({ set }) => onAccentChanged(set),
  onLoadError: (reason) => console.warn("Loading the accent settings failed", reason),
});

export const iconStore = createSettingStore<IconPreference>({
  initial: "evergreen",
  load: async () => (await getIconSettings()).icon,
  follow: ({ set }) => onIconChanged(set),
});

export const readAloudStore = createSettingStore<ReadAloudSettings>({
  initial: { voice: "", rate: 1 },
  load: () => getReadAloudSettings(),
  follow: ({ set }) => onReadAloudChanged(set),
  onLoadError: (reason) => console.warn("Loading the read aloud settings failed", reason),
});
