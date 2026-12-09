import { describe, expect, it } from "vite-plus/test";
import {
  defaultReaderSettings,
  epubGap,
  epubStyles,
  flattenToc,
  guardEpubContent,
  isCFIOnPage,
  pageStartCFI,
  rangeSpeechText,
  sortEpubBookmarks,
  sortEpubHighlights,
  stripActiveContent,
} from "./epubContent";
import type { EpubBookmark, EpubHighlight } from "../api";

const section = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>s</title>
<meta http-equiv="refresh" content="0; url=https://example.com/"/></head>
<body onload="steal()"><h1>One</h1><script>steal()</script>
<p onclick="steal()">Text</p><a href="javascript:steal()">bad</a><a href="#ok">good</a>
<iframe src="https://example.com/"></iframe><img src="blob:x" alt="figure"/></body></html>`;

describe("stripActiveContent", () => {
  it("removes scripts, handlers, embeds and javascript links from XHTML", () => {
    const cleaned = stripActiveContent(section, "application/xhtml+xml");
    expect(cleaned).not.toMatch(/script|onclick|onload|javascript:|iframe|refresh/i);
    expect(cleaned).toContain("<h1>One</h1>");
    expect(cleaned).toContain('href="#ok"');
    expect(cleaned).toContain('src="blob:x"');
  });

  it("falls back to HTML for sections that are not well-formed XHTML", () => {
    const cleaned = stripActiveContent(
      "<html><body><p>Open<br><script>steal()</script></body></html>",
      "application/xhtml+xml",
    );
    expect(cleaned.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(cleaned).toContain("Open");
    expect(cleaned).not.toContain("steal");
  });
});

describe("stripActiveContent for other markup", () => {
  it("cleans an HTML document as HTML", () => {
    const cleaned = stripActiveContent('<p onclick="steal()">Text</p>', "text/html");

    expect(cleaned.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(cleaned).not.toContain("onclick");
  });

  it("keeps an SVG image an SVG document", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="steal()"><circle r="1"/></svg>';

    const cleaned = stripActiveContent(svg, "image/svg+xml");

    expect(cleaned).toContain("<circle");
    expect(cleaned).not.toContain("onload");
    expect(cleaned).not.toContain("<!DOCTYPE html>");
  });
});

describe("guardEpubContent", () => {
  it("leaves events without a usable detail alone", async () => {
    const target = new EventTarget();
    guardEpubContent(target);

    expect(target.dispatchEvent(new Event("load"))).toBe(true);
    expect(target.dispatchEvent(new CustomEvent("load", { detail: "script" }))).toBe(true);
    expect(target.dispatchEvent(new CustomEvent("data", { detail: null }))).toBe(true);

    const bytes = new Uint8Array([1]);
    const binary: { data: unknown; type: string } = { data: bytes, type: "image/svg+xml" };
    target.dispatchEvent(new CustomEvent("data", { detail: binary }));
    expect(await binary.data).toBe(bytes);
  });

  it("refuses script resources and cleans markup as it loads", async () => {
    const target = new EventTarget();
    guardEpubContent(target);

    const script = { isScript: true, allow: true };
    target.dispatchEvent(new CustomEvent("load", { detail: script }));
    expect(script.allow).toBe(false);

    const image = { isScript: false, allow: true };
    target.dispatchEvent(new CustomEvent("load", { detail: image }));
    expect(image.allow).toBe(true);

    const markup = { data: Promise.resolve(section), type: "application/xhtml+xml" };
    target.dispatchEvent(new CustomEvent("data", { detail: markup }));
    expect(await markup.data).not.toContain("<script");

    const style = { data: "body{}", type: "text/css" };
    target.dispatchEvent(new CustomEvent("data", { detail: style }));
    expect(style.data).toBe("body{}");
  });
});

describe("epubStyles", () => {
  it("sets the text size and keeps code on the page", () => {
    const css = epubStyles({ ...defaultReaderSettings, epubFontScale: 120 }, "light");
    expect(css).toContain("font-size: 120% !important");
    expect(css).toContain("white-space: pre-wrap");
    expect(css).not.toContain("color-scheme: dark");
  });

  it("uses the reader's colors in the dark theme", () => {
    expect(epubStyles(defaultReaderSettings, "dark")).toContain("color-scheme: dark");
  });

  it("keeps the book's fonts and lets its line height win by default", () => {
    const css = epubStyles(defaultReaderSettings, "light");
    expect(css).not.toContain("font-family");
    expect(css).toContain("p, li, blockquote, dd { line-height: 1.7; }");
  });

  it.each([
    ["serif", "Hiragino Mincho ProN"],
    ["sans", "Hiragino Sans"],
  ] as const)("sets the %s font on everything but code", (epubFont, family) => {
    const css = epubStyles({ ...defaultReaderSettings, epubFont }, "light");
    expect(css).toContain(family);
    expect(css).toContain(":not(pre, code, kbd, samp, pre *, code *)");
  });

  it.each([
    ["narrow", "1.45"],
    ["wide", "2.1"],
  ] as const)("overrides the book's line height when it is %s", (epubLineHeight, value) => {
    expect(epubStyles({ ...defaultReaderSettings, epubLineHeight }, "light")).toContain(
      `line-height: ${value} !important`,
    );
  });
});

describe("epubGap", () => {
  it("widens the space beside the text from narrow to wide", () => {
    expect([epubGap("narrow"), epubGap("normal"), epubGap("wide")]).toEqual(["3%", "6%", "11%"]);
  });
});

describe("flattenToc", () => {
  it("indents nested entries and skips entries without a target", () => {
    expect(
      flattenToc([
        { label: " One ", href: "c1.xhtml", subitems: [{ label: "1.1", href: "c1.xhtml#a" }] },
        { label: "Part", subitems: [{ label: "Two", href: "c2.xhtml" }] },
      ]),
    ).toEqual([
      { key: "0", label: "One", href: "c1.xhtml", depth: 0 },
      { key: "0.0", label: "1.1", href: "c1.xhtml#a", depth: 1 },
      { key: "1.0", label: "Two", href: "c2.xhtml", depth: 1 },
    ]);
    expect(flattenToc(null)).toEqual([]);
  });
});

function makeHighlight(id: number, sectionNumber: number, cfi: string): EpubHighlight {
  return {
    id,
    color: "yellow",
    text: "t",
    note: "",
    location: { kind: "epub", section: sectionNumber, cfi },
    createdAt: "",
  };
}

describe("flattenToc without labels", () => {
  it("leaves the label of an unnamed entry empty", () => {
    expect(flattenToc([{ href: "c1.xhtml" }])).toEqual([
      { key: "0", label: "", href: "c1.xhtml", depth: 0 },
    ]);
  });
});

describe("sortEpubHighlights", () => {
  it("orders highlights as they appear in the book", () => {
    const sorted = sortEpubHighlights([
      makeHighlight(1, 2, "epubcfi(/6/4!/4/2,/1:0,/1:3)"),
      makeHighlight(2, 1, "epubcfi(/6/2!/4/10,/1:0,/1:3)"),
      makeHighlight(3, 1, "epubcfi(/6/2!/4/4,/1:5,/1:9)"),
    ]);
    expect(sorted.map((highlight) => highlight.id)).toEqual([3, 2, 1]);
  });
});

function makeBookmark(sectionNumber: number, cfi: string): EpubBookmark {
  return { location: { kind: "epub", section: sectionNumber, cfi, progress: 0 }, createdAt: "" };
}

describe("bookmarks", () => {
  const page = "epubcfi(/6/4!/4,/2/1:0,/10/1:5)";

  it("finds no bookmarks on a page it cannot read", () => {
    expect(isCFIOnPage("epubcfi(/6/4!/4/2/1:0)", "epubcfi(/6/4!/4,/2/1:0)")).toBe(false);
  });

  it("marks a page by where it starts", () => {
    expect(pageStartCFI(page)).toBe("epubcfi(/6/4!/4/2/1:0)");
  });

  it("finds the bookmarks that fall on a page", () => {
    expect(isCFIOnPage("epubcfi(/6/4!/4/2/1:0)", page)).toBe(true);
    expect(isCFIOnPage("epubcfi(/6/4!/4/6/1:3)", page)).toBe(true);
    expect(isCFIOnPage("epubcfi(/6/4!/4/10/1:5)", page)).toBe(false);
    expect(isCFIOnPage("epubcfi(/6/2!/4/6/1:3)", page)).toBe(false);
    expect(isCFIOnPage("epubcfi(/6/6!/4/2/1:0)", page)).toBe(false);
    expect(isCFIOnPage("epubcfi(/6/4!/4/2)", "epubcfi(/6/4!/4/2)")).toBe(true);
    expect(isCFIOnPage("not a cfi", page)).toBe(false);
  });

  it("orders bookmarks as they appear in the book", () => {
    const sorted = sortEpubBookmarks([
      makeBookmark(2, "epubcfi(/6/4!/4/2/1:0)"),
      makeBookmark(1, "epubcfi(/6/2!/4/10/1:0)"),
      makeBookmark(1, "epubcfi(/6/2!/4/4/1:0)"),
    ]);
    expect(sorted.map((bookmark) => bookmark.location.cfi)).toEqual([
      "epubcfi(/6/2!/4/4/1:0)",
      "epubcfi(/6/2!/4/10/1:0)",
      "epubcfi(/6/4!/4/2/1:0)",
    ]);
  });
});

describe("rangeSpeechText", () => {
  it("reads what the page shows, a block to a line, without ruby readings", () => {
    const doc = document.implementation.createHTMLDocument("section");
    doc.body.innerHTML =
      "<h1>Chapter   One</h1><p id='first'>The opening line\n  runs on.</p>" +
      "<p><ruby>漢字<rt>かんじ</rt></ruby>を読む</p><p id='last'>Cut here</p><script>x()</script>";
    const range = doc.createRange();
    range.setStart((doc.querySelector("#first") as Element).firstChild as Node, 4);
    range.setEnd((doc.querySelector("#last") as Element).firstChild as Node, 3);

    expect(rangeSpeechText(range)).toBe("opening line runs on.\n漢字を読む\nCut");
  });

  it("reads a range inside one text node", () => {
    const doc = document.implementation.createHTMLDocument("section");
    doc.body.innerHTML = "<p>Only part of this</p>";
    const text = (doc.querySelector("p") as Element).firstChild as Node;
    const range = doc.createRange();
    range.setStart(text, 5);
    range.setEnd(text, 9);
    expect(rangeSpeechText(range)).toBe("part");
  });

  it("reads a range that spans a whole document", () => {
    const doc = document.implementation.createHTMLDocument("");
    doc.body.innerHTML = "<p>All of it</p>";
    const range = doc.createRange();
    range.selectNodeContents(doc);

    expect(rangeSpeechText(range)).toBe("All of it");
  });

  it("skips text outside any element", () => {
    const fragment = document.createDocumentFragment();
    fragment.append("loose ", Object.assign(document.createElement("p"), { textContent: "kept" }));
    const range = document.createRange();
    range.selectNodeContents(fragment);

    expect(rangeSpeechText(range)).toBe("kept");
  });
});
