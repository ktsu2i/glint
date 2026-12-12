import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../shared/i18n/i18n";

const api = vi.hoisted(() => ({
  listCollections: vi.fn(),
  createCollection: vi.fn(),
  renameCollection: vi.fn(),
  removeCollection: vi.fn(),
  addBookToCollection: vi.fn(),
  removeBookFromCollection: vi.fn(),
}));

vi.mock("./api", () => api);

import { useLibraryCollections } from "./useLibraryCollections";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

const work = { id: 1, name: "Work", bookIds: [] };

beforeEach(() => {
  vi.clearAllMocks();
  api.listCollections.mockResolvedValue([work]);
});

describe("useLibraryCollections", () => {
  it("loads the collections and reloads them after each change", async () => {
    const setError = vi.fn();
    const { result } = renderHook(() => useLibraryCollections(setError), { wrapper });
    await waitFor(() => expect(result.current.collections).toEqual([work]));

    api.removeCollection.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await act(async () => {
      await expect(result.current.create("New")).resolves.toBe(true);
      await expect(result.current.rename(1, "Projects")).resolves.toBe(true);
      await expect(result.current.addBook(1, "book-1")).resolves.toBe(true);
      await expect(result.current.removeBook(1, "book-1")).resolves.toBe(true);
      await expect(result.current.remove(1)).resolves.toBe(true);
      await expect(result.current.remove(1)).resolves.toBe(false);
    });

    expect(api.createCollection).toHaveBeenCalledWith("New");
    expect(api.renameCollection).toHaveBeenCalledWith(1, "Projects");
    expect(api.addBookToCollection).toHaveBeenCalledWith(1, "book-1");
    expect(api.removeBookFromCollection).toHaveBeenCalledWith(1, "book-1");
    expect(api.listCollections).toHaveBeenCalledTimes(7);
    expect(setError).toHaveBeenCalledWith("");
  });

  it("reports a failed load and a failed change", async () => {
    const setError = vi.fn();
    api.listCollections.mockRejectedValueOnce("offline");
    const { result } = renderHook(() => useLibraryCollections(setError), { wrapper });
    await waitFor(() => expect(result.current.error).toBe("Could not load collections."));

    api.createCollection.mockRejectedValueOnce(
      new Error("A collection with this name already exists."),
    );
    api.renameCollection.mockRejectedValueOnce("broken");
    await act(async () => {
      await expect(result.current.create("Work")).resolves.toBe(false);
    });
    expect(setError).toHaveBeenLastCalledWith("A collection with this name already exists.");
    await act(async () => {
      await expect(result.current.rename(1, "Other")).resolves.toBe(false);
    });
    expect(setError).toHaveBeenLastCalledWith("Could not update the collection.");
    expect(result.current.collections).toEqual([work]);
    // Reloading after the change succeeded, so the load error is gone.
    expect(result.current.error).toBe("");
  });
});
