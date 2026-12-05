import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { rangeAnchor, useDocumentTheme } from "./epubDom";

describe("useDocumentTheme", () => {
  it("follows the theme of the document", async () => {
    document.documentElement.dataset.theme = "dark";
    const { result } = renderHook(() => useDocumentTheme());
    expect(result.current).toBe("dark");

    await act(async () => {
      document.documentElement.dataset.theme = "light";
    });
    expect(result.current).toBe("light");
    delete document.documentElement.dataset.theme;
  });
});

describe("rangeAnchor", () => {
  it("has no anchor without a reader or outside a frame", () => {
    const range = document.createRange();
    range.selectNodeContents(document.body);

    expect(rangeAnchor(range, null)).toBeNull();
    expect(rangeAnchor(range, document.createElement("div"))).toBeNull();
  });
});
