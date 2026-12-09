import { act, renderHook, waitFor } from "@testing-library/react";
import type { View } from "foliate-js/view.js";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const footnote = vi.hoisted(() => ({ isNoteReference: vi.fn(), loadNote: vi.fn() }));
vi.mock("./footnote", () => footnote);
const dom = vi.hoisted(() => ({ rangeAnchor: vi.fn() }));
vi.mock("./epubDom", () => dom);

import { useEpubNote } from "./useEpubNote";

const anchor = { x: 100, top: 300, bottom: 316, width: 800 };

function makeView() {
  return { book: { sections: [] }, goTo: vi.fn(async () => {}) } as unknown as View & {
    goTo: ReturnType<typeof vi.fn>;
  };
}

function detail(href = "notes.xhtml#n1") {
  const a = document.createElement("a");
  document.createElement("p").append(a);
  return { a, href };
}

function openHook() {
  const reader = document.createElement("section");
  return renderHook(() => useEpubNote({ current: reader }));
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("useEpubNote", () => {
  it("opens the note a note reference points to, next to the reference", async () => {
    footnote.isNoteReference.mockReturnValue(true);
    footnote.loadNote.mockResolvedValue(["The note."]);
    dom.rangeAnchor.mockReturnValue(anchor);
    const view = makeView();
    const beforeFollow = vi.fn();
    const { result } = openHook();

    let handled = false;
    act(() => {
      handled = result.current.open(view, detail(), beforeFollow);
    });

    expect(handled).toBe(true);
    await waitFor(() =>
      expect(result.current.note).toEqual({
        anchor,
        href: "notes.xhtml#n1",
        paragraphs: ["The note."],
      }),
    );
    expect(beforeFollow).not.toHaveBeenCalled();
    expect(view.goTo).not.toHaveBeenCalled();

    act(() => result.current.close());
    expect(result.current.note).toBeNull();
  });

  it("leaves other links, and books not open yet, to foliate-js", () => {
    footnote.isNoteReference.mockReturnValue(false);
    const { result } = openHook();

    expect(result.current.open(makeView(), detail(), vi.fn())).toBe(false);
    footnote.isNoteReference.mockReturnValue(true);
    const unopened = Object.assign(makeView(), { book: undefined });
    expect(result.current.open(unopened, detail(), vi.fn())).toBe(false);
    expect(footnote.loadNote).not.toHaveBeenCalled();
  });

  it("follows the link when its note cannot be read or placed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    footnote.isNoteReference.mockReturnValue(true);
    const failure = new Error("broken");
    footnote.loadNote
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(["The note."]);
    dom.rangeAnchor.mockReturnValueOnce(anchor).mockReturnValueOnce(anchor).mockReturnValue(null);
    const { result } = openHook();

    async function follow(href: string) {
      const view = makeView();
      const beforeFollow = vi.fn();
      act(() => {
        result.current.open(view, detail(href), beforeFollow);
      });
      await waitFor(() => expect(view.goTo).toHaveBeenCalledWith(href));
      expect(beforeFollow).toHaveBeenCalledTimes(1);
    }

    await follow("a.xhtml#n");
    await follow("b.xhtml#n");
    await follow("c.xhtml#n");
    expect(warn).toHaveBeenCalledWith("Reading the note failed", failure);
    expect(result.current.note).toBeNull();
  });

  it("drops a note that loads after the reader moved on", async () => {
    footnote.isNoteReference.mockReturnValue(true);
    let finish: ((paragraphs: string[]) => void) | undefined;
    footnote.loadNote.mockReturnValue(
      new Promise<string[]>((resolve) => {
        finish = resolve;
      }),
    );
    dom.rangeAnchor.mockReturnValue(anchor);
    const view = makeView();
    const { result } = openHook();

    act(() => {
      result.current.open(view, detail(), vi.fn());
      result.current.close();
    });
    await act(async () => finish?.(["Late."]));

    expect(result.current.note).toBeNull();
    expect(view.goTo).not.toHaveBeenCalled();
  });
});
