import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { syncDocumentAccent, syncDocumentTheme } from "../features/settings/theme";
import { onAccentChanged, onAppearanceChanged } from "../shared/api/events";
import {
  getAccentSettings,
  getAppearanceSettings,
  type AccentPreference,
  type ThemePreference,
} from "../shared/api/settings";
import { errorMessage } from "../shared/i18n/error";

export function useAppTheme() {
  const { t } = useTranslation();
  const [theme, setTheme] = useState<ThemePreference>("system");
  const [accent, setAccent] = useState<AccentPreference>("evergreen");

  useLayoutEffect(() => syncDocumentTheme(theme), [theme]);
  useLayoutEffect(() => syncDocumentAccent(accent), [accent]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [loadedTheme, loadedAccent] = await Promise.all([
          getAppearanceSettings(),
          getAccentSettings(),
        ]);
        if (active) {
          setTheme(loadedTheme.theme);
          setAccent(loadedAccent.accent);
        }
      } catch (reason) {
        console.warn(errorMessage(reason, t("error.loadAppearance")));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => onAppearanceChanged(setTheme), []);
  useEffect(() => onAccentChanged(setAccent), []);
}
