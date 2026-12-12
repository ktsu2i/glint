import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ savePageLayout: vi.fn() }));
vi.mock("../api", () => ({ savePageLayout: backend.savePageLayout }));

import type { BookFile } from "../../../shared/api/books";
import { usePageLayout } from "./usePageLayout";

describe("usePageLayout", () => {
  it("opens in the default layout unless the book was switched to its own", () => {
    const followsDefault = { id: "book-1", pageLayout: "" } as BookFile;
    const ownLayout = { id: "book-2", pageLayout: "single" } as BookFile;

    expect(renderHook(() => usePageLayout(followsDefault, "spread")).result.current).toMatchObject({
      layout: "spread",
      initial: "spread",
    });
    expect(renderHook(() => usePageLayout(ownLayout, "spread")).result.current).toMatchObject({
      layout: "single",
      initial: "single",
    });
  });

  it("keeps the new layout when it cannot be saved, and the one it opened in", async () => {
    backend.savePageLayout.mockRejectedValue(new Error("disk full"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const book = { id: "book-1", pageLayout: "single" } as BookFile;
    const { result } = renderHook(() => usePageLayout(book, "single"));

    act(() => result.current.changeLayout("spread"));

    expect(result.current.layout).toBe("spread");
    expect(result.current.initial).toBe("single");
    await waitFor(() => expect(warn).toHaveBeenCalled());
    warn.mockRestore();
  });
});
