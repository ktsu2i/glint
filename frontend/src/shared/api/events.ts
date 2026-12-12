import { Events } from "@wailsio/runtime";
import type { AccentPreference, LanguagePreference, ThemePreference } from "./settings";

const appearanceChangedEvent = "settings:appearance-changed";
const accentChangedEvent = "settings:accent-changed";
const languageChangedEvent = "settings:language-changed";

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

export function onLanguageChanged(callback: (language: LanguagePreference) => void): () => void {
  return Events.On(languageChangedEvent, (event) => {
    const language = field(event.data, "language");
    if (isLanguage(language)) {
      callback(language);
    }
  });
}
