import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../../shared/i18n/error";
import {
  addBookToCollection,
  createCollection,
  listCollections,
  removeBookFromCollection,
  removeCollection,
  renameCollection,
  type Collection,
} from "./api";

export function useLibraryCollections(setError: (message: string) => void) {
  const { t } = useTranslation();
  const [collections, setCollections] = useState<Collection[]>([]);

  const refresh = useCallback(async () => {
    try {
      setCollections(await listCollections());
    } catch (reason) {
      setError(errorMessage(reason, t("error.loadCollections")));
    }
  }, [setError, t]);

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- initial load; setState runs after await.
    void refresh();
  }, [refresh]);

  // Runs a change and reloads the collections, and reports whether it worked.
  async function change(action: () => Promise<unknown>): Promise<boolean> {
    setError("");
    try {
      await action();
      return true;
    } catch (reason) {
      setError(errorMessage(reason, t("error.saveCollection")));
      return false;
    } finally {
      await refresh();
    }
  }

  // Reports whether the collection was deleted, which the person may decline.
  async function remove(id: number): Promise<boolean> {
    let removed = false;
    await change(async () => {
      removed = await removeCollection(id);
    });
    return removed;
  }

  return {
    collections,
    refresh,
    create: (name: string) => change(() => createCollection(name)),
    rename: (id: number, name: string) => change(() => renameCollection(id, name)),
    remove,
    addBook: (id: number, bookId: string) => change(() => addBookToCollection(id, bookId)),
    removeBook: (id: number, bookId: string) => change(() => removeBookFromCollection(id, bookId)),
  };
}

export type LibraryCollections = ReturnType<typeof useLibraryCollections>;
