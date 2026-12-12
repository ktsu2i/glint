import type { AccentPreference, ThemePreference } from "../../shared/api/settings";

export const SYSTEM_DARK_THEME_QUERY = "(prefers-color-scheme: dark)";

export function syncDocumentTheme(
  preference: ThemePreference,
  root: HTMLElement = document.documentElement,
  mediaQuery: MediaQueryList = window.matchMedia(SYSTEM_DARK_THEME_QUERY),
): () => void {
  const apply = () => {
    const resolved = preference === "system" ? (mediaQuery.matches ? "dark" : "light") : preference;
    root.dataset.theme = resolved;
    root.dataset.themePreference = preference;
    root.style.colorScheme = resolved;
  };

  apply();
  if (preference === "system") {
    mediaQuery.addEventListener("change", apply);
  }

  return () => {
    if (preference === "system") {
      mediaQuery.removeEventListener("change", apply);
    }
  };
}

export function syncDocumentAccent(
  accent: AccentPreference,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.accent = accent;
}

/** Marks whether the accent tints the background; the CSS keeps it neutral unless it does. */
export function syncDocumentTint(
  enabled: boolean,
  root: HTMLElement = document.documentElement,
): void {
  root.dataset.tint = enabled ? "on" : "off";
}
