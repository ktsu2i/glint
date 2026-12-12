import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TranslationKey } from "../../../shared/i18n/locales/en";
import { errorMessage } from "../../../shared/i18n/error";

type SavedListOptions<T> = {
  load: (bookId: string) => Promise<T[]>;
  loadErrorKey: TranslationKey;
  onLoaded?: (entries: T[]) => void;
};

export function useSavedList<T>(bookId: string | undefined, options: SavedListOptions<T>) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<T[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loadSaved = useEffectEvent((id: string) => options.load(id));
  const savedLoaded = useEffectEvent((saved: T[]) => options.onLoaded?.(saved));
  const loadFailed = useEffectEvent((reason: unknown) =>
    errorMessage(reason, t(options.loadErrorKey)),
  );

  const [listedBookId, setListedBookId] = useState(bookId);
  if (listedBookId !== bookId) {
    setListedBookId(bookId);
    setEntries([]);
    setLoaded(false);
    setBusy(false);
    setError("");
  }

  useEffect(() => {
    let active = true;
    if (bookId === undefined) {
      return () => {
        active = false;
      };
    }
    const load = async () => {
      try {
        const saved = await loadSaved(bookId);
        if (active) {
          savedLoaded(saved);
          setEntries(saved);
          setLoaded(true);
        }
      } catch (reason: unknown) {
        if (active) {
          setLoaded(true);
          setError(loadFailed(reason));
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [bookId]);

  const change = useCallback(
    async (action: () => Promise<void>, errorKey: TranslationKey): Promise<boolean> => {
      setBusy(true);
      setError("");
      try {
        await action();
        return true;
      } catch (reason: unknown) {
        setError(errorMessage(reason, t(errorKey)));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  return { entries, setEntries, loaded, busy, setBusy, error, setError, change };
}
