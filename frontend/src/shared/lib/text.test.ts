import { describe, expect, it } from "vite-plus/test";
import { isTextNode, normalizePageText } from "./text";

describe("normalizePageText", () => {
  it("preserves line boundaries while removing layout whitespace", () => {
    expect(
      normalizePageText([
        { str: "Chapter", hasEOL: false },
        { str: "One", hasEOL: true },
        { str: "Body", hasEOL: false },
      ]),
    ).toBe("Chapter One\nBody");
  });

  it("normalizes missing strings, repeated spaces, and blank lines", () => {
    expect(
      normalizePageText([{}, { str: "  alpha   beta  ", hasEOL: true }, { str: "\n\n\n gamma" }]),
    ).toBe("alpha beta\n\n gamma");
  });
});

describe("isTextNode", () => {
  it("recognizes text nodes", () => {
    expect(isTextNode(document.createTextNode("text"))).toBe(true);
    expect(isTextNode(document.createElement("p"))).toBe(false);
    expect(isTextNode(null)).toBe(false);
  });
});
