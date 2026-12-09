import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const foliate = vi.hoisted(() => ({ createFoliateView: vi.fn() }));
vi.mock("./foliate", () => foliate);
vi.mock("./useEpubSettings", () => ({
  loadReaderSettings: async () => ({
    epubFontScale: 100,
    epubFont: "original",
    epubLineHeight: "normal",
    epubMargin: "normal",
  }),
}));

import { I18nProvider } from "../../../shared/i18n/i18n";
import type { EpubHighlight } from "../api";
import { useFoliateView, type FoliateHandlers } from "./useFoliateView";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

class BareView extends HTMLElement {
  book: { toc?: unknown[]; transformTarget?: EventTarget } = {};
  renderer: HTMLElement | undefined = undefined;
  open = vi.fn(async (_url: string) => {});
  init = vi.fn(async () => {});
  goTo = vi.fn(async () => {});
  close = vi.fn();
  addAnnotation = vi.fn(async (_annotation: { value: string }) => {});
}
customElements.define("bare-foliate-view", BareView);

function highlightIn(
  section: number,
  cfi: string,
  color: EpubHighlight["color"] = "green",
): EpubHighlight {
  return {
    id: section,
    color,
    text: "",
    note: "",
    location: { kind: "epub", section, cfi },
    createdAt: "",
  };
}

function handlers(): FoliateHandlers {
  return {
    handleKeyDown: vi.fn(),
    handleWheel: vi.fn(),
    handleClick: vi.fn(),
    handleSelection: vi.fn(),
    handleAnnotation: vi.fn(),
    clearSelection: vi.fn(),
  };
}

function openView({
  view = new BareView(),
  stage = document.createElement("div"),
  highlights = [] as EpubHighlight[],
  initialSection = 1,
}: {
  view?: BareView;
  stage?: HTMLDivElement | null;
  highlights?: EpubHighlight[];
  initialSection?: number;
} = {}) {
  foliate.createFoliateView.mockResolvedValue({
    view,
    drawHighlight: vi.fn(),
  });
  const handlersRef = { current: handlers() };
  const onRelocate = vi.fn();
  const onLink = vi.fn();
  const options = {
    stageRef: { current: stage },
    url: "/book/epub",
    initialCfi: "",
    initialSection,
    handlersRef,
    highlightsRef: { current: highlights },
    initialLayout: Promise.resolve<"single">("single"),
    onSettingsLoaded: vi.fn(),
    onRelocate,
    onLink,
  };
  const hook = renderHook(() => useFoliateView(options), { wrapper });
  return { ...hook, view, handlers: handlersRef.current, onRelocate, onLink };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useFoliateView", () => {
  it("waits for a stage to show the book on", async () => {
    openView({ stage: null });
    await act(async () => {});

    expect(foliate.createFoliateView).not.toHaveBeenCalled();
  });

  it("opens a book without a renderer or resources to guard", async () => {
    const { result, view } = openView();

    await waitFor(() => expect(result.current.view).toBe(view));
    expect(result.current.toc).toEqual([]);
    expect(view.init).toHaveBeenCalledWith({ showTextStart: true });
  });

  it("reports a link inside the book, and keeps the reader in place when asked", async () => {
    const { result, view, onLink } = openView();
    await waitFor(() => expect(result.current.view).toBe(view));

    const followed = new CustomEvent("link", { detail: { href: "ch2.xhtml" }, cancelable: true });
    view.dispatchEvent(followed);
    onLink.mockReturnValue(true);
    const kept = new CustomEvent("link", { detail: { href: "notes.xhtml#n1" }, cancelable: true });
    view.dispatchEvent(kept);

    expect(onLink).toHaveBeenNthCalledWith(1, { href: "ch2.xhtml" }, view);
    expect(followed.defaultPrevented).toBe(false);
    expect(kept.defaultPrevented).toBe(true);
  });

  it("fills in what a location report leaves out", async () => {
    const { result, view, onRelocate } = openView();
    await waitFor(() => expect(result.current.view).toBe(view));

    act(() => {
      view.dispatchEvent(new CustomEvent("relocate", { detail: { fraction: 0.5, cfi: "a" } }));
    });

    const location = {
      cfi: "a",
      fraction: 0.5,
      section: 1,
      sectionCount: 0,
      tocHref: "",
      tocLabel: "",
    };
    expect(result.current.location).toEqual(location);
    expect(onRelocate).toHaveBeenCalledWith(location, null);
  });

  it("passes section events on and clears the selection when it collapses", async () => {
    const { result, view, handlers: on } = openView();
    await waitFor(() => expect(result.current.view).toBe(view));
    const doc = document.implementation.createHTMLDocument("section");
    doc.body.innerHTML = "<p>Text</p>";

    act(() => {
      view.dispatchEvent(new CustomEvent("load", { detail: { doc, index: 0 } }));
    });
    doc.dispatchEvent(new WheelEvent("wheel"));
    expect(on.handleWheel).toHaveBeenCalled();

    vi.spyOn(doc, "getSelection").mockReturnValueOnce(null);
    doc.dispatchEvent(new Event("selectionchange"));
    expect(on.clearSelection).toHaveBeenCalledOnce();

    vi.spyOn(doc, "getSelection").mockReturnValue({ isCollapsed: false } as Selection);
    doc.dispatchEvent(new Event("selectionchange"));
    expect(on.clearSelection).toHaveBeenCalledOnce();
  });

  it("draws the highlights of a section, in yellow when the highlight is gone", async () => {
    const highlights = [highlightIn(1, "first"), highlightIn(2, "second")];
    const { result, view } = openView({ highlights });
    await waitFor(() => expect(result.current.view).toBe(view));

    act(() => {
      view.dispatchEvent(new CustomEvent("create-overlay", { detail: { index: 0 } }));
    });
    expect(view.addAnnotation).toHaveBeenCalledExactlyOnceWith({ value: "first" });

    const draw = vi.fn();
    act(() => {
      view.dispatchEvent(
        new CustomEvent("draw-annotation", { detail: { draw, annotation: { value: "gone" } } }),
      );
    });
    expect(draw).toHaveBeenCalledWith(expect.any(Function), { color: "#ffd000" });
  });

  it("stops opening when unmounted before the view or the book is ready", async () => {
    let finishCreating!: (value: unknown) => void;
    foliate.createFoliateView.mockReturnValueOnce(
      new Promise((resolve) => {
        finishCreating = resolve;
      }),
    );
    const options = {
      stageRef: { current: document.createElement("div") },
      url: "/book/epub",
      initialCfi: "",
      initialSection: 1,
      handlersRef: { current: null },
      highlightsRef: { current: [] },
      initialLayout: Promise.resolve<"single">("single"),
      onSettingsLoaded: vi.fn(),
      onRelocate: vi.fn(),
      onLink: vi.fn(),
    };
    const early = renderHook(() => useFoliateView(options), { wrapper });
    early.unmount();
    const unused = new BareView();
    await act(async () => finishCreating({ view: unused, drawHighlight: vi.fn() }));
    expect(unused.open).not.toHaveBeenCalled();

    const view = new BareView();
    let finishOpening!: () => void;
    view.open.mockReturnValue(
      new Promise<void>((resolve) => {
        finishOpening = resolve;
      }),
    );
    const late = openView({ view });
    await waitFor(() => expect(view.open).toHaveBeenCalled());
    late.unmount();
    await act(async () => finishOpening());

    expect(view.close).toHaveBeenCalled();
    expect(view.init).not.toHaveBeenCalled();
  });

  it("stays quiet about a book that fails to open after unmount", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const view = new BareView();
    let fail!: (reason: unknown) => void;
    view.open.mockReturnValue(
      new Promise<void>((_, reject) => {
        fail = reject;
      }),
    );
    const { unmount } = openView({ view });
    await waitFor(() => expect(view.open).toHaveBeenCalled());
    unmount();

    await act(async () => fail(new Error("broken")));

    expect(warn).not.toHaveBeenCalled();
  });
});
