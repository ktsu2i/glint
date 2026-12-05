import type { View } from "foliate-js/view.js";
import { describe, expect, it, vi } from "vite-plus/test";
import { sectionIndexAt, tocLabelAt } from "./sectionAt";

describe("sectionIndexAt", () => {
  const fractions = [0, 0.25, 0.25, 0.75, 1];

  it("finds the section that holds the fraction", () => {
    expect(sectionIndexAt(fractions, 0)).toBe(0);
    expect(sectionIndexAt(fractions, 0.1)).toBe(0);
    expect(sectionIndexAt(fractions, 0.5)).toBe(2);
    expect(sectionIndexAt(fractions, 0.9)).toBe(3);
  });

  it("skips empty sections", () => {
    expect(sectionIndexAt(fractions, 0.25)).toBe(2);
  });

  it("returns the last section at the end", () => {
    expect(sectionIndexAt(fractions, 1)).toBe(3);
  });

  it("returns null without sections", () => {
    expect(sectionIndexAt([], 0.5)).toBeNull();
    expect(sectionIndexAt([0], 0.5)).toBeNull();
  });
});

function viewWith(fractions: number[], label: string | undefined) {
  return {
    getSectionFractions: () => fractions,
    getProgressOf: vi.fn(() => ({ tocItem: label === undefined ? null : { label } })),
  } as unknown as View;
}

describe("tocLabelAt", () => {
  it("names the table of contents entry of the section", () => {
    const view = viewWith([0, 0.5, 1], " Chapter 2 ");

    expect(tocLabelAt(view, 0.75)).toBe("Chapter 2");
    expect(view.getProgressOf).toHaveBeenCalledWith(1);
  });

  it("has no label without a view, sections, or entry", () => {
    expect(tocLabelAt(null, 0.5)).toBe("");
    expect(tocLabelAt(viewWith([], "Chapter"), 0.5)).toBe("");
    expect(tocLabelAt(viewWith([0, 1], undefined), 0.5)).toBe("");
  });
});
