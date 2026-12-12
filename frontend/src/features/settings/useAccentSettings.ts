import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { onAccentChanged } from "../../shared/api/events";
import {
  getAccentSettings,
  saveAccentSettings,
  type AccentPreference,
} from "../../shared/api/settings";
import { errorMessage } from "../../shared/i18n/error";
import { syncDocumentAccent } from "./theme";

export function useAccentSettings() {
  const { t } = useTranslation();
  const [accent, setAccent] = useState<AccentPreference>("evergreen");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => syncDocumentAccent(accent), [accent]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getAccentSettings();
        if (active) setAccent(loaded.accent);
      } catch (reason) {
        if (active) setError(errorMessage(reason, t("error.loadAppearance")));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => onAccentChanged(setAccent), []);

  async function changeAccent(next: AccentPreference) {
    if (next === accent) return;
    const previous = accent;
    setAccent(next);
    setError("");
    setSaving(true);
    try {
      const saved = await saveAccentSettings(next);
      setAccent(saved.accent);
    } catch (reason) {
      setAccent(previous);
      setError(errorMessage(reason, t("error.saveAppearance")));
    } finally {
      setSaving(false);
    }
  }

  return { accent, loading, saving, error, changeAccent };
}
