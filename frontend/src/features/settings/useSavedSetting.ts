import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import { errorMessage } from "../../shared/i18n/error";

type SavedSettingOptions<T> = {
  initial: T;
  /** Loads the saved value; pass a stable function. */
  load: () => Promise<T>;
  /** Saves a value and returns what was saved; pass a stable function. */
  save: (value: T) => Promise<T>;
  loadError: TranslationKey;
  saveError: TranslationKey;
};

/**
 * Loads one saved setting and saves changes optimistically, putting the old value back
 * when saving fails.
 */
export function useSavedSetting<T>({
  initial,
  load,
  save,
  loadError,
  saveError,
}: SavedSettingOptions<T>) {
  const { t } = useTranslation();
  const [value, setValue] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        const loaded = await load();
        if (active) setValue(loaded);
      } catch (reason) {
        if (active) setError(errorMessage(reason, t(loadError)));
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [load, loadError, t]);

  async function change(next: T) {
    if (Object.is(next, value)) return;
    const previous = value;
    setValue(next);
    setError("");
    setSaving(true);
    try {
      setValue(await save(next));
    } catch (reason) {
      setValue(previous);
      setError(errorMessage(reason, t(saveError)));
    } finally {
      setSaving(false);
    }
  }

  return { value, setValue, loading, saving, busy: loading || saving, error, change };
}
