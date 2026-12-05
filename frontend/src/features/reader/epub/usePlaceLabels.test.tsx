import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { View } from "foliate-js/view.js";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import { usePlaceLabels } from "./usePlaceLabels";

function wrapper({ children }: { children: ReactNode }) {
  return <I18nProvider initialLanguage="en">{children}</I18nProvider>;
}

describe("usePlaceLabels", () => {
  it("falls back to the section number when the table of contents has no label", async () => {
    const getTOCItemOf = vi.fn(async (cfi: string) => {
      if (cfi === "missing") throw new Error("not in the book");
      return cfi === "labelled" ? { label: " Chapter " } : null;
    });
    const view = { getTOCItemOf } as unknown as View;
    const labelled = { location: { cfi: "labelled", section: 1 } };
    const unlabelled = { location: { cfi: "unlabelled", section: 2 } };
    const missing = { location: { cfi: "missing", section: 3 } };
    const places = [labelled, unlabelled, missing];

    const { result } = renderHook(() => usePlaceLabels(view, "bookmarks", [], places), {
      wrapper,
    });

    await waitFor(() => expect(result.current(labelled)).toBe("Chapter"));
    expect(result.current(unlabelled)).toBe("Section 2");
    expect(result.current(missing)).toBe("Section 3");
    expect(getTOCItemOf).toHaveBeenCalledTimes(3);
  });
});
