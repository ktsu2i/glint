import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getLibrarySettings: vi.fn(),
  saveLibrarySettings: vi.fn(),
}));
vi.mock("./api", () => ({
  getLibrarySettings: backend.getLibrarySettings,
  saveLibrarySettings: backend.saveLibrarySettings,
}));
const libraryEvents = vi.hoisted(() => ({ listeners: [] as Array<() => void> }));
vi.mock("../../shared/api/events", () => ({
  onLibrarySettingsChanged: (callback: () => void) => {
    libraryEvents.listeners.push(callback);
    return () => {
      libraryEvents.listeners = libraryEvents.listeners.filter((entry) => entry !== callback);
    };
  },
}));
import type { BookSummary } from "../../shared/api/books";
import { I18nProvider } from "../../shared/i18n/i18n";
import { LibrarySortMenu } from "./LibrarySortMenu";
import { sortBooks, useLibrarySortOrder, type LibrarySortOrder } from "./librarySort";

function book(overrides: Partial<BookSummary> & { id: string }): BookSummary {
  return {
    title: overrides.id,
    fileName: `${overrides.id}.pdf`,
    size: 1,
    pageCount: 100,
    lastPage: 1,
    importedAt: "2026-01-01T00:00:00Z",
    lastOpenedAt: "",
    coverUrl: "",
    coverStatus: "ready",
    available: true,
    ...overrides,
  };
}

const books = [
  book({ id: "a", title: "Go 10", importedAt: "2026-03-01T00:00:00Z", lastPage: 10 }),
  book({
    id: "b",
    title: "go 9",
    importedAt: "2026-01-01T00:00:00Z",
    lastOpenedAt: "2026-04-02T00:00:00Z",
    lastPage: 80,
  }),
  book({
    id: "c",
    title: "Algorithms",
    importedAt: "2026-02-01T00:00:00Z",
    lastOpenedAt: "2026-04-05T00:00:00Z",
    lastPage: 30,
  }),
  book({ id: "d", title: "Zig", importedAt: "2026-04-01T00:00:00Z", pageCount: 0 }),
];

function ids(sorted: BookSummary[]) {
  return sorted.map((item) => item.id);
}

describe("sortBooks", () => {
  it("lists recently opened books first, then unopened books by newest import", () => {
    expect(ids(sortBooks(books, "recent", "en"))).toEqual(["c", "b", "d", "a"]);
  });

  it("lists the newest imports first", () => {
    expect(ids(sortBooks(books, "added", "en"))).toEqual(["d", "a", "c", "b"]);
  });

  it("sorts titles ignoring case and comparing numbers naturally", () => {
    expect(ids(sortBooks(books, "title", "en"))).toEqual(["c", "b", "a", "d"]);
  });

  it("lists the books read furthest first", () => {
    expect(ids(sortBooks(books, "progress", "en"))).toEqual(["b", "c", "a", "d"]);
  });

  it("breaks ties by recently opened, treating a broken date as never", () => {
    const tied = [
      book({ id: "x", title: "Same", importedAt: "broken", lastPage: 50 }),
      book({
        id: "y",
        title: "same",
        importedAt: "broken",
        lastPage: 50,
        lastOpenedAt: "2026-05-01T00:00:00Z",
      }),
    ];

    for (const order of ["added", "title", "progress"] as const) {
      expect(ids(sortBooks(tied, order, "en"))).toEqual(["y", "x"]);
    }
  });

  it("leaves the given array untouched", () => {
    const original = [...books];
    sortBooks(books, "title", "en");
    expect(books).toEqual(original);
  });
});

describe("useLibrarySortOrder", () => {
  let saved = "recent";
  beforeEach(() => {
    saved = "recent";
    backend.getLibrarySettings.mockReset().mockImplementation(async () => ({ sortOrder: saved }));
    backend.saveLibrarySettings
      .mockReset()
      .mockImplementation(async (settings: { sortOrder: string }) => {
        saved = settings.sortOrder;
        return settings;
      });
  });
  afterEach(() => window.localStorage.clear());

  it("remembers the chosen order in the library", async () => {
    const first = renderHook(() => useLibrarySortOrder());
    expect(first.result.current[0]).toBe("recent");
    act(() => first.result.current[1]("title"));
    expect(first.result.current[0]).toBe("title");
    expect(backend.saveLibrarySettings).toHaveBeenCalledWith({ sortOrder: "title" });

    const second = renderHook(() => useLibrarySortOrder());
    await waitFor(() => expect(second.result.current[0]).toBe("title"));
    expect(window.localStorage.length).toBe(0);
  });

  it("falls back to recently opened for an unknown saved order", async () => {
    saved = "size";
    const { result } = renderHook(() => useLibrarySortOrder());
    await waitFor(() => expect(backend.getLibrarySettings).toHaveBeenCalled());
    expect(result.current[0]).toBe("recent");
  });
});

describe("useLibrarySortOrder failures", () => {
  it("keeps recently opened when the saved order cannot be loaded", async () => {
    backend.getLibrarySettings.mockReset().mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result } = renderHook(() => useLibrarySortOrder());

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(result.current[0]).toBe("recent");
  });

  it("keeps the chosen order over one loaded later, and when it cannot be saved", async () => {
    let answer!: (settings: { sortOrder: string }) => void;
    backend.getLibrarySettings.mockReset().mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    backend.saveLibrarySettings.mockReset().mockRejectedValue(new Error("disk full"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result } = renderHook(() => useLibrarySortOrder());

    act(() => result.current[1]("progress"));
    act(() => result.current[1]("size" as LibrarySortOrder));
    await act(async () => answer({ sortOrder: "title" }));

    expect(result.current[0]).toBe("progress");
    expect(backend.saveLibrarySettings).toHaveBeenCalledOnce();
    await waitFor(() => expect(warn).toHaveBeenCalled());
  });

  it("ignores an order loaded after unmount", async () => {
    let answer!: (settings: { sortOrder: string }) => void;
    backend.getLibrarySettings.mockReset().mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result, unmount } = renderHook(() => useLibrarySortOrder());
    unmount();

    await act(async () => answer({ sortOrder: "title" }));
    expect(result.current[0]).toBe("recent");
  });
});

describe("useLibrarySortOrder and the settings window", () => {
  it("follows an order saved in the settings window", async () => {
    backend.getLibrarySettings.mockResolvedValue({ sortOrder: "recent" });
    const { result } = renderHook(() => useLibrarySortOrder());
    await waitFor(() => expect(backend.getLibrarySettings).toHaveBeenCalled());

    backend.getLibrarySettings.mockResolvedValue({ sortOrder: "title" });
    act(() => libraryEvents.listeners.forEach((listener) => listener()));

    await waitFor(() => expect(result.current[0]).toBe("title"));
  });

  it("warns when the new order cannot be loaded", async () => {
    backend.getLibrarySettings.mockResolvedValue({ sortOrder: "recent" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderHook(() => useLibrarySortOrder());
    await waitFor(() => expect(backend.getLibrarySettings).toHaveBeenCalled());

    backend.getLibrarySettings.mockRejectedValue(new Error("gone"));
    act(() => libraryEvents.listeners.forEach((listener) => listener()));

    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith("Loading the library sort order failed", expect.any(Error)),
    );
  });
});

describe("LibrarySortMenu", () => {
  it("shows the current order and reports the chosen one", async () => {
    const onOrderChange = vi.fn();
    render(
      <I18nProvider initialLanguage="ja">
        <LibrarySortMenu order="recent" onOrderChange={onOrderChange} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "本の並び順: 最近開いた順" }));
    expect(
      (await screen.findByRole("menuitemradio", { name: "最近開いた順" })).getAttribute(
        "aria-checked",
      ),
    ).toBe("true");
    fireEvent.click(screen.getByRole("menuitemradio", { name: "タイトル順" }));
    expect(onOrderChange).toHaveBeenCalledWith("title");
  });
});
