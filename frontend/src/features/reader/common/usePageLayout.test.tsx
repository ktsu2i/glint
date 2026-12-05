import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({ savePageLayout: vi.fn(), getPageLayoutSettings: vi.fn() }));
vi.mock("../api", () => ({ savePageLayout: backend.savePageLayout }));
vi.mock("../../../shared/api/settings", () => ({
  getPageLayoutSettings: backend.getPageLayoutSettings,
}));

import type { BookFile } from "../../../shared/api/books";
import { usePageLayout } from "./usePageLayout";

const followsDefault = { id: "book-1", pageLayout: "" } as BookFile;

describe("usePageLayout", () => {
  it("opens in a single page when the default layout cannot be loaded", async () => {
    backend.getPageLayoutSettings.mockRejectedValue(new Error("no settings"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { result } = renderHook(() => usePageLayout(followsDefault));

    await expect(result.current.initial).resolves.toBe("single");
    expect(warn).toHaveBeenCalled();
  });

  it("keeps the new layout when it cannot be saved", async () => {
    backend.savePageLayout.mockRejectedValue(new Error("disk full"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const book = { id: "book-1", pageLayout: "single" } as BookFile;
    const { result } = renderHook(() => usePageLayout(book));

    act(() => result.current.changeLayout("spread"));

    expect(result.current.layout).toBe("spread");
    await waitFor(() => expect(warn).toHaveBeenCalled());
  });

  it("ignores a default layout that arrives after unmount", async () => {
    let answer!: (settings: { defaultLayout: string }) => void;
    backend.getPageLayoutSettings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { result, unmount } = renderHook(() => usePageLayout(followsDefault));
    unmount();

    answer({ defaultLayout: "spread" });
    await expect(result.current.initial).resolves.toBe("spread");
    expect(result.current.layout).toBe("single");
  });
});
