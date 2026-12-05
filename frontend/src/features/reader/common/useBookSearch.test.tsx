import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ searchBook: vi.fn() }));
vi.mock("../api", () => ({ searchBook: backend.searchBook }));

import { I18nProvider, resources } from "../../../shared/i18n/i18n";
import { useBookSearch } from "./useBookSearch";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

const result = { pageNumber: 2, location: "page:2", headingPath: "", excerpt: "go", matchCount: 1 };

describe("useBookSearch", () => {
  beforeEach(() => {
    backend.searchBook.mockReset();
  });

  it("searches the book for the trimmed query", async () => {
    backend.searchBook.mockResolvedValue([result]);
    const { result: hook } = renderHook(() => useBookSearch("book-1"), { wrapper });

    act(() => hook.current.setQuery("  go "));
    await act(() => hook.current.submit());

    expect(backend.searchBook).toHaveBeenCalledWith("book-1", "go");
    expect(hook.current.submittedQuery).toBe("go");
    expect(hook.current.results).toEqual([result]);
    expect(hook.current.searching).toBe(false);
  });

  it("does nothing without a book", async () => {
    const { result: hook } = renderHook(() => useBookSearch(undefined), { wrapper });
    act(() => hook.current.setQuery("go"));
    await act(() => hook.current.submit());
    expect(backend.searchBook).not.toHaveBeenCalled();
  });

  it("clears the results for a blank query", async () => {
    backend.searchBook.mockResolvedValue([result]);
    const { result: hook } = renderHook(() => useBookSearch("book-1"), { wrapper });
    act(() => hook.current.setQuery("go"));
    await act(() => hook.current.submit());

    act(() => hook.current.setQuery("  "));
    await act(() => hook.current.submit());

    expect(hook.current.submittedQuery).toBe("");
    expect(hook.current.results).toEqual([]);
  });

  it("keeps only the answer to the latest search", async () => {
    const answers: Array<{ resolve: (value: unknown) => void; reject: (reason: unknown) => void }> =
      [];
    backend.searchBook.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          answers.push({ resolve, reject });
        }),
    );
    const { result: hook } = renderHook(() => useBookSearch("book-1"), { wrapper });

    for (const query of ["first", "second", "third"]) {
      act(() => hook.current.setQuery(query));
      act(() => void hook.current.submit());
    }

    await act(async () => {
      answers[0]?.resolve([result]);
      answers[1]?.reject(new Error("stale"));
    });
    expect(hook.current.searching).toBe(true);
    expect(hook.current.error).toBe("");

    await act(async () => answers[2]?.reject("failed"));
    expect(hook.current.searching).toBe(false);
    expect(hook.current.results).toEqual([]);
    expect(hook.current.error).toBe(resources.en.translation["error.searchBook"]);
  });
});
