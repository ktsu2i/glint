import type { FoliateBook } from "foliate-js/view.js";
import { describe, expect, it } from "vite-plus/test";
import { isNoteReference, loadNote, noteParagraphs } from "./footnote";

function parse(body: string): Document {
  return new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>${body}</body></html>`,
    "application/xhtml+xml",
  );
}

function linkIn(body: string): Element {
  const doc = parse(body);
  document.body.replaceChildren(document.importNode(doc.body, true));
  const link = document.querySelector("a");
  if (!link) {
    throw new Error("no link");
  }
  return link;
}

function bookWith(notes: string, sectionCount = 2): FoliateBook {
  return {
    sections: Array.from({ length: sectionCount }, (_, index) =>
      index === 1 ? { createDocument: async () => parse(notes) } : {},
    ),
    resolveHref: (href: string) => {
      const [path, id] = href.split("#");
      if (path === "missing.xhtml") {
        return null;
      }
      const index = path === "notes.xhtml" ? 1 : 0;
      return { index, anchor: (doc: Document) => (id ? doc.querySelector(`#${id}`) : 0) };
    },
  };
}

describe("isNoteReference", () => {
  it("knows links marked as note references", () => {
    expect(isNoteReference(linkIn('<a epub:type="noteref" href="#n1">1</a>'))).toBe(true);
    expect(isNoteReference(linkIn('<a role="doc-biblioref" href="#b1">[1]</a>'))).toBe(true);
    expect(isNoteReference(linkIn('<a epub:type="glossref other" href="#g1">term</a>'))).toBe(true);
  });

  it("treats a raised link as a note reference, but not a link back from a note", () => {
    expect(isNoteReference(linkIn('<sup><a href="#n1">1</a></sup>'))).toBe(true);
    expect(isNoteReference(linkIn('<a href="#n1"><sup>1</sup></a>'))).toBe(true);
    expect(isNoteReference(linkIn('<a href="#n1" style="vertical-align: super">1</a>'))).toBe(true);
    expect(isNoteReference(linkIn('<a href="#n1" style="vertical-align: top">1</a>'))).toBe(true);
    expect(isNoteReference(linkIn('<a href="#n1" style="vertical-align: text-top">1</a>'))).toBe(
      true,
    );
    expect(isNoteReference(linkIn('<a href="#n1" style="vertical-align: 4px">1</a>'))).toBe(true);
    expect(isNoteReference(linkIn('<sup><a epub:type="backlink" href="#r1">1</a></sup>'))).toBe(
      false,
    );
    expect(isNoteReference(linkIn('<sup><a role="doc-backlink" href="#r1">1</a></sup>'))).toBe(
      false,
    );
  });

  it("leaves ordinary links alone", () => {
    expect(isNoteReference(linkIn('<p><a href="ch2.xhtml">Chapter Two</a></p>'))).toBe(false);
    expect(isNoteReference(linkIn('<a href="ch2.xhtml"><em>Two</em><em>Three</em></a>'))).toBe(
      false,
    );
  });

  it("does not look at a link outside a window", () => {
    const doc = parse('<a href="#n1">1</a>');
    const link = doc.querySelector("a");
    expect(link && isNoteReference(link)).toBe(false);
  });
});

describe("noteParagraphs", () => {
  it("reads each paragraph of a note as plain text", () => {
    const doc = parse(
      "<aside><p>First  <b>line</b>\n of the note.</p><p> </p><li>Second</li></aside>",
    );
    const note = doc.querySelector("aside");

    expect(note && noteParagraphs(note)).toEqual(["First line of the note.", "Second"]);
  });

  it("reads a note without paragraphs as one", () => {
    const doc = parse("<div>Only <i>text</i></div>");
    const note = doc.querySelector("div");

    expect(note && noteParagraphs(note)).toEqual(["Only text"]);
  });
});

describe("loadNote", () => {
  it("reads the block that holds the anchor a link names", async () => {
    const book = bookWith(
      '<aside epub:type="footnote" id="n1"><p>The note.</p></aside>' +
        '<p><span><a id="n2" href="#r2">2</a></span> Another note.</p>',
    );

    await expect(loadNote(book, "notes.xhtml#n1")).resolves.toEqual(["The note."]);
    await expect(loadNote(book, "notes.xhtml#n2")).resolves.toEqual(["2 Another note."]);
  });

  it("reads what follows an anchor that sits right in the body", async () => {
    const book = bookWith('<a id="n1"></a><div>The note.</div><a id="n2"></a><span>x</span>');

    await expect(loadNote(book, "notes.xhtml#n1")).resolves.toEqual(["The note."]);
    await expect(loadNote(book, "notes.xhtml#n2")).resolves.toBeNull();
  });

  it("finds no note where a link leads somewhere else", async () => {
    const long = `<section id="ch"><p>${"word ".repeat(500)}</p></section>`;
    const book = bookWith(`${long}<p id="empty"> </p>`);

    await expect(loadNote(book, "missing.xhtml#n1")).resolves.toBeNull();
    await expect(loadNote(book, "text.xhtml#n1")).resolves.toBeNull();
    await expect(loadNote(book, "notes.xhtml")).resolves.toBeNull();
    await expect(loadNote(book, "notes.xhtml#none")).resolves.toBeNull();
    await expect(loadNote(book, "notes.xhtml#ch")).resolves.toBeNull();
    await expect(loadNote(book, "notes.xhtml#empty")).resolves.toBeNull();
    await expect(loadNote(bookWith("", 1), "notes.xhtml#n1")).resolves.toBeNull();
  });
});
