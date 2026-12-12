import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  syncDocumentAccent,
  syncDocumentTheme,
  syncDocumentTint,
} from "../features/settings/theme";
import { onAccentChanged, onAppearanceChanged, onTintChanged } from "../shared/api/events";
import {
  getAccentSettings,
  getAppearanceSettings,
  getTintSettings,
  type AccentPreference,
  type ThemePreference,
} from "../shared/api/settings";
import { errorMessage } from "../shared/i18n/error";

export function useAppTheme() {
  const { t } = useTranslation();
  const [theme, setTheme] = useState<ThemePreference>("system");
  const [accent, setAccent] = useState<AccentPreference>("evergreen");
  const [tint, setTint] = useState(false);

  useLayoutEffect(() => syncDocumentTheme(theme), [theme]);
  useLayoutEffect(() => syncDocumentAccent(accent), [accent]);
  useLayoutEffect(() => syncDocumentTint(tint), [tint]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getAppearanceSettings();
        if (active) setTheme(loaded.theme);
      } catch (reason) {
        console.warn(errorMessage(reason, t("error.loadAppearance")));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getAccentSettings();
        if (active) setAccent(loaded.accent);
      } catch (reason) {
        console.warn(errorMessage(reason, t("error.loadAppearance")));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getTintSettings();
        if (active) setTint(loaded.enabled);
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
  useEffect(() => onTintChanged(setTint), []);
  useEffect(() => onAccentChanged(setAccent), []);
}
