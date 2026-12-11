import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ listBooks: vi.fn() }));
vi.mock("./api", () => backend);

import type { BookSummary } from "../../shared/api/books";
import { I18nProvider } from "../../shared/i18n/i18n";
import { useLibraryBooks } from "./useLibraryBooks";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

const first = { id: "book-1", title: "First" } as BookSummary;
const second = { id: "book-2", title: "Second" } as BookSummary;

describe("useLibraryBooks", () => {
  it("replaces only the updated book", async () => {
    backend.listBooks.mockResolvedValue([first, second]);
    const { result } = renderHook(() => useLibraryBooks(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    const renamed = { ...second, title: "Renamed" };
    act(() => result.current.replaceBook(renamed));

    expect(result.current.books).toEqual([first, renamed]);
  });

  it("shows the error of a failed load", async () => {
    backend.listBooks.mockRejectedValue(new Error("no library"));
    const { result } = renderHook(() => useLibraryBooks(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("no library");
  });

  it("clears a load error once the library loads, but keeps an action's error", async () => {
    backend.listBooks.mockRejectedValueOnce(new Error("no library")).mockResolvedValue([first]);
    const { result } = renderHook(() => useLibraryBooks(), { wrapper });
    await waitFor(() => expect(result.current.error).toBe("no library"));

    await act(() => result.current.refresh());
    expect(result.current.error).toBe("");
    expect(result.current.books).toEqual([first]);

    act(() => result.current.setError("Some files could not be added."));
    await act(() => result.current.refresh());
    expect(result.current.error).toBe("Some files could not be added.");
  });
});
