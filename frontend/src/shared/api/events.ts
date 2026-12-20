import { Events } from "@wailsio/runtime";
import type {
  AccentPreference,
  IconPreference,
  LanguagePreference,
  ReadAloudSettings,
  ShortcutBindings,
  ThemePreference,
} from "./settings";
import { toShortcutBindings } from "./settings";

const appearanceChangedEvent = "settings:appearance-changed";
const accentChangedEvent = "settings:accent-changed";
const iconChangedEvent = "settings:icon-changed";
const languageChangedEvent = "settings:language-changed";
const readAloudChangedEvent = "settings:read-aloud-changed";
const readerChangedEvent = "settings:reader-changed";
const libraryChangedEvent = "settings:library-changed";
const shortcutsChangedEvent = "settings:shortcuts-changed";
const shortcutHintsChangedEvent = "settings:shortcut-hints-changed";

function isTheme(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

const accents = new Set<unknown>(["evergreen", "violet", "ember", "cobalt", "coral", "graphite"]);

function isAccent(value: unknown): value is AccentPreference {
  return accents.has(value);
}

function isLanguage(value: unknown): value is LanguagePreference {
  return value === "en" || value === "ja";
}

function field(data: unknown, key: string): unknown {
  if (typeof data !== "object" || data === null || !(key in data)) {
    return undefined;
  }
  return Reflect.get(data, key) as unknown;
}

export function onAppearanceChanged(callback: (theme: ThemePreference) => void): () => void {
  return Events.On(appearanceChangedEvent, (event) => {
    const theme = field(event.data, "theme");
    if (isTheme(theme)) {
      callback(theme);
    }
  });
}

export function onAccentChanged(callback: (accent: AccentPreference) => void): () => void {
  return Events.On(accentChangedEvent, (event) => {
    const accent = field(event.data, "accent");
    if (isAccent(accent)) {
      callback(accent);
    }
  });
}

/** Calls back with the app icon saved in any window; the backend checks the name. */
export function onIconChanged(callback: (icon: IconPreference) => void): () => void {
  return Events.On(iconChangedEvent, (event) => {
    const icon = field(event.data, "icon");
    if (typeof icon === "string" && icon !== "") {
      callback(icon as IconPreference);
    }
  });
}

export function onLanguageChanged(callback: (language: LanguagePreference) => void): () => void {
  return Events.On(languageChangedEvent, (event) => {
    const language = field(event.data, "language");
    if (isLanguage(language)) {
      callback(language);
    }
  });
}

export function onReadAloudChanged(callback: (settings: ReadAloudSettings) => void): () => void {
  return Events.On(readAloudChangedEvent, (event) => {
    const voice = field(event.data, "voice");
    const japaneseVoice = field(event.data, "japaneseVoice");
    const rate = field(event.data, "rate");
    if (
      typeof voice === "string" &&
      typeof japaneseVoice === "string" &&
      typeof rate === "number"
    ) {
      callback({ voice, japaneseVoice, rate });
    }
  });
}

/** Calls back when the EPUB text settings are saved, from any window. */
export function onReaderSettingsChanged(callback: () => void): () => void {
  return Events.On(readerChangedEvent, () => callback());
}

/** Calls back when the library settings are saved, from any window. */
export function onLibrarySettingsChanged(callback: () => void): () => void {
  return Events.On(libraryChangedEvent, () => callback());
}

/** Calls back with the keyboard shortcuts saved in any window. */
export function onShortcutsChanged(callback: (bindings: ShortcutBindings) => void): () => void {
  return Events.On(shortcutsChangedEvent, (event) => {
    const bindings = field(event.data, "bindings");
    if (typeof bindings === "object" && bindings !== null) {
      callback(toShortcutBindings(bindings));
    }
  });
}

/** Calls back with whether buttons show their keys, as saved in any window. */
export function onShortcutHintsChanged(callback: (show: boolean) => void): () => void {
  return Events.On(shortcutHintsChangedEvent, (event) => {
    const show = field(event.data, "show");
    if (typeof show === "boolean") {
      callback(show);
    }
  });
}
