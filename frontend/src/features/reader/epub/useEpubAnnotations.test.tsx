import { act, renderHook, waitFor } from "@testing-library/react";
import type { View } from "foliate-js/view.js";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  addBookmark: vi.fn(),
  addHighlight: vi.fn(),
  changeHighlightColor: vi.fn(),
  changeHighlightNote: vi.fn(),
  listBookmarks: vi.fn(),
  listHighlights: vi.fn(),
  removeBookmark: vi.fn(),
  removeHighlight: vi.fn(),
}));
vi.mock("../api", () => backend);

import { I18nProvider } from "../../../shared/i18n/i18n";
import type { EpubBookmark, EpubHighlight } from "../api";
import { useEpubBookmarks, useEpubHighlights, type ReaderLocation } from "./useEpubAnnotations";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

function highlight(id: number, cfi: string): EpubHighlight {
  return {
    id,
    color: "yellow",
    text: `text ${id}`,
    note: "",
    location: { kind: "epub", section: 1, cfi },
    createdAt: "",
  };
}

function bookmark(cfi: string): EpubBookmark {
  return { location: { kind: "epub", section: 1, cfi, progress: 0 }, createdAt: "" };
}

function fakeView() {
  return {
    addAnnotation: vi.fn(async () => {}),
    deleteAnnotation: vi.fn(async () => {}),
  };
}

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

const location: ReaderLocation = {
  cfi: "epubcfi(/6/2!/4,/2/1:0,/4/1:0)",
  fraction: 0.2,
  section: 1,
  sectionCount: 3,
  tocHref: "",
  tocLabel: "",
};

function renderHighlights(view: ReturnType<typeof fakeView> | null, at: ReaderLocation | null) {
  const highlightsRef = { current: [] as EpubHighlight[] };
  return renderHook(
    () => useEpubHighlights("book-1", view as unknown as View | null, at, highlightsRef),
    { wrapper },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  backend.listHighlights.mockResolvedValue([]);
  backend.listBookmarks.mockResolvedValue([]);
});

describe("useEpubHighlights", () => {
  it("draws the saved highlights and ignores ones that cannot be drawn", async () => {
    backend.listHighlights.mockResolvedValue([highlight(1, "epubcfi(/6/2!/4/2)")]);
    const view = fakeView();
    view.addAnnotation.mockRejectedValue(new Error("section not loaded"));

    renderHighlights(view, location);

    await waitFor(() =>
      expect(view.addAnnotation).toHaveBeenCalledWith({ value: "epubcfi(/6/2!/4/2)" }),
    );
  });

  it("does nothing before the book is shown", async () => {
    const { result } = renderHighlights(null, null);
    await waitFor(() => expect(result.current.loaded).toBe(true));

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.save({ cfi: "a", text: "a", section: 1 }, "yellow");
      await result.current.recolor(1, "pink");
      await result.current.remove(1, vi.fn());
    });

    expect(saved).toBe(false);
    expect(backend.changeHighlightColor).not.toHaveBeenCalled();
    expect(backend.removeHighlight).not.toHaveBeenCalled();
  });

  it("counts the pages of a highlight made before the location is known", async () => {
    backend.addHighlight.mockResolvedValue(highlight(2, "epubcfi(/6/4!/4/2)"));
    const { result } = renderHighlights(fakeView(), null);
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(() =>
      result.current.save({ cfi: "epubcfi(/6/4!/4/2)", text: "a", section: 2 }, "green"),
    );

    expect(backend.addHighlight).toHaveBeenCalledWith(
      "book-1",
      expect.objectContaining({ pageCount: 2 }),
    );
  });

  it("recolors only the chosen highlight, and nothing for an unknown one", async () => {
    backend.listHighlights.mockResolvedValue([
      highlight(1, "epubcfi(/6/2!/4/2)"),
      highlight(2, "epubcfi(/6/2!/4/4)"),
    ]);
    backend.changeHighlightColor.mockResolvedValue("pink");
    const { result } = renderHighlights(fakeView(), location);
    await waitFor(() => expect(result.current.highlights).toHaveLength(2));

    await act(() => result.current.recolor(3, "pink"));
    expect(backend.changeHighlightColor).not.toHaveBeenCalled();

    await act(() => result.current.recolor(2, "pink"));
    expect(result.current.highlights.map((entry) => entry.color)).toEqual(["yellow", "pink"]);
  });

  it("saves a note on only the chosen highlight", async () => {
    backend.listHighlights.mockResolvedValue([
      highlight(1, "epubcfi(/6/2!/4/2)"),
      highlight(2, "epubcfi(/6/2!/4/4)"),
    ]);
    backend.changeHighlightNote.mockResolvedValue("revisit");
    const { result } = renderHighlights(fakeView(), location);
    await waitFor(() => expect(result.current.highlights).toHaveLength(2));

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.saveNote(2, "revisit");
    });

    expect(saved).toBe(true);
    expect(backend.changeHighlightNote).toHaveBeenCalledWith("book-1", 2, "revisit");
    expect(result.current.highlights.map((entry) => entry.note)).toEqual(["", "revisit"]);
  });

  it("ignores changes while another one is saving", async () => {
    backend.listHighlights.mockResolvedValue([highlight(1, "epubcfi(/6/2!/4/2)")]);
    const removing = pending<undefined>();
    backend.removeHighlight.mockReturnValue(removing.promise);
    const { result } = renderHighlights(fakeView(), location);
    await waitFor(() => expect(result.current.highlights).toHaveLength(1));

    act(() => void result.current.remove(1, vi.fn()));
    let saved: boolean | undefined;
    let noteSaved: boolean | undefined;
    await act(async () => {
      saved = await result.current.save({ cfi: "a", text: "a", section: 1 }, "yellow");
      await result.current.recolor(1, "pink");
      noteSaved = await result.current.saveNote(1, "note");
    });
    await act(async () => removing.resolve(undefined));

    expect(saved).toBe(false);
    expect(noteSaved).toBe(false);
    expect(backend.changeHighlightColor).not.toHaveBeenCalled();
    expect(backend.changeHighlightNote).not.toHaveBeenCalled();
  });
});

describe("useEpubBookmarks", () => {
  it("cannot bookmark a page before the location is known", async () => {
    const { result } = renderHook(() => useEpubBookmarks("book-1", null), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(() => result.current.togglePage());

    expect(backend.addBookmark).not.toHaveBeenCalled();
  });

  it("replaces a bookmark at the same place and keeps the others in order", async () => {
    const elsewhere = bookmark("epubcfi(/6/8!/4/2/1:0)");
    backend.listBookmarks.mockResolvedValue([elsewhere]);
    backend.addBookmark.mockResolvedValue(bookmark("epubcfi(/6/2!/4/2/1:0)"));
    const { result } = renderHook(() => useEpubBookmarks("book-1", location), { wrapper });
    await waitFor(() => expect(result.current.bookmarks).toHaveLength(1));

    await act(() => result.current.togglePage());

    expect(result.current.bookmarks.map((entry) => entry.location.cfi)).toEqual([
      "epubcfi(/6/2!/4/2/1:0)",
      "epubcfi(/6/8!/4/2/1:0)",
    ]);
  });

  it("ignores changes while another one is saving", async () => {
    const saved = bookmark("epubcfi(/6/8!/4/2/1:0)");
    backend.listBookmarks.mockResolvedValue([saved]);
    const removing = pending<undefined>();
    backend.removeBookmark.mockReturnValue(removing.promise);
    const { result } = renderHook(() => useEpubBookmarks("book-1", location), { wrapper });
    await waitFor(() => expect(result.current.bookmarks).toHaveLength(1));

    act(() => void result.current.remove(saved));
    await act(async () => {
      await result.current.remove(saved);
      await result.current.togglePage();
    });
    await act(async () => removing.resolve(undefined));

    expect(backend.removeBookmark).toHaveBeenCalledOnce();
    expect(backend.addBookmark).not.toHaveBeenCalled();
  });
});
