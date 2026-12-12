import { useTranslation } from "react-i18next";
import { errorMessage } from "../../shared/i18n/error";
import { createLoadedStore, useLoadedStore } from "../../shared/lib/loadedStore";
import {
  addBookToCollection,
  createCollection,
  listCollections,
  removeBookFromCollection,
  removeCollection,
  renameCollection,
  type Collection,
} from "./api";

const collectionsStore = createLoadedStore<Collection[]>({ initial: [], load: listCollections });

export function useLibraryCollections(setError: (message: string) => void) {
  const { t } = useTranslation();
  const { value: collections, loadFailure } = useLoadedStore(collectionsStore);
  const refresh = collectionsStore.reload;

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
    /** Why the collections could not be loaded, for the library to show with its own errors. */
    error: loadFailure === undefined ? "" : errorMessage(loadFailure, t("error.loadCollections")),
    refresh,
    create: (name: string) => change(() => createCollection(name)),
    rename: (id: number, name: string) => change(() => renameCollection(id, name)),
    remove,
    addBook: (id: number, bookId: string) => change(() => addBookToCollection(id, bookId)),
    removeBook: (id: number, bookId: string) => change(() => removeBookFromCollection(id, bookId)),
  };
}

export type LibraryCollections = ReturnType<typeof useLibraryCollections>;
