import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import { errorMessage } from "../../shared/i18n/error";
import { useSettingStore, type SettingStore } from "../../shared/lib/settingStore";

type SavedSettingOptions<T> = {
  store: SettingStore<T>;
  /** Saves a value and returns what was saved. */
  save: (value: T) => Promise<T>;
  loadError: TranslationKey;
  saveError: TranslationKey;
};

/**
 * Shows one saved setting and saves changes optimistically, putting the old value back
 * when saving fails.
 */
export function useSavedSetting<T>({ store, save, loadError, saveError }: SavedSettingOptions<T>) {
  const { t } = useTranslation();
  const { value, loading, loadFailure } = useSettingStore(store);
  const [saving, setSaving] = useState(false);
  const [saveFailure, setSaveFailure] = useState("");

  async function change(next: T) {
    if (Object.is(next, value)) return;
    const previous = value;
    store.set(next);
    setSaveFailure("");
    setSaving(true);
    try {
      store.set(await save(next));
    } catch (reason) {
      store.set(previous);
      setSaveFailure(errorMessage(reason, t(saveError)));
    } finally {
      setSaving(false);
    }
  }

  const error =
    saveFailure || (loadFailure === undefined ? "" : errorMessage(loadFailure, t(loadError)));
  return { value, loading, saving, busy: loading || saving, error, change };
}
