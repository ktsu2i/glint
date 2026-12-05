import { describe, expect, it, vi } from "vite-plus/test";

const foliate = vi.hoisted(() => ({
  View: vi.fn(function View() {}),
  highlight: vi.fn(() => "highlight"),
}));
vi.mock("foliate-js/view.js", () => ({ View: foliate.View }));
vi.mock("foliate-js/overlayer.js", () => ({ Overlayer: { highlight: foliate.highlight } }));

import { createFoliateView } from "./foliate";

describe("createFoliateView", () => {
  it("creates a view and draws highlights with foliate-js", async () => {
    const { view, drawHighlight } = await createFoliateView();
    const rects = {} as DOMRectList;

    expect(view).toBeInstanceOf(foliate.View);
    expect(drawHighlight(rects, { color: "yellow" })).toBe("highlight");
    expect(foliate.highlight).toHaveBeenCalledWith(rects, { color: "yellow" });
  });
});
