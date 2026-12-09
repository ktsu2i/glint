import type { FoliateBook } from "foliate-js/view.js";

const opsNamespace = "http://www.idpf.org/2007/ops";
const referenceTypes = ["noteref", "biblioref", "glossref"];
const referenceRoles = ["doc-noteref", "doc-biblioref", "doc-glossref"];
const inline = "a, span, sup, sub, em, strong, i, b, small, big";
// A note longer than this is more likely a whole section the link points into.
const maxNoteLength = 2000;

function words(value: string | null | undefined): Set<string> {
  return new Set((value ?? "").split(/\s+/).filter(Boolean));
}

function isRaised(element: Element | null): boolean {
  if (!element) {
    return false;
  }
  if (element.matches("sup")) {
    return true;
  }
  const align = element.ownerDocument.defaultView?.getComputedStyle(element).verticalAlign ?? "";
  return align === "super" || align === "top" || align === "text-top" || /^\d/.test(align);
}

/**
 * Whether a link points to a note: marked as a note reference, or a raised number that is
 * not a link back from the note.
 */
export function isNoteReference(link: Element): boolean {
  const types = words(link.getAttributeNS(opsNamespace, "type"));
  const roles = words(link.getAttribute("role"));
  if (
    referenceTypes.some((type) => types.has(type)) ||
    referenceRoles.some((role) => roles.has(role))
  ) {
    return true;
  }
  if (types.has("backlink") || roles.has("doc-backlink")) {
    return false;
  }
  const only = link.children.length === 1 ? link.children[0] : null;
  return isRaised(link) || isRaised(only ?? null) || isRaised(link.parentElement);
}

/** The element holding the note an anchor names: the block around it, or what follows it. */
function noteElement(target: Element): Element | null {
  let element = target;
  while (element.matches(inline) && element.parentElement) {
    element = element.parentElement;
  }
  if (element === element.ownerDocument.body) {
    const next = target.nextElementSibling;
    return next && !next.matches(inline) ? next : null;
  }
  return element;
}

function cleanText(value: string): string {
  return value.replaceAll(/\s+/g, " ").trim();
}

/** The note as plain paragraphs, so nothing from the book runs in the app's own page. */
export function noteParagraphs(note: Element): string[] {
  const blocks = Array.from(note.querySelectorAll("p, li, dd, blockquote"));
  const paragraphs = (blocks.length > 0 ? blocks : [note]).map((block) =>
    cleanText(block.textContent),
  );
  return paragraphs.filter((paragraph) => paragraph !== "");
}

/**
 * Reads the note a link inside the book points to, or null when the link does not lead to
 * a note short enough to show in place.
 */
export async function loadNote(book: FoliateBook, href: string): Promise<string[] | null> {
  const resolved = book.resolveHref(href);
  const section = resolved ? book.sections[resolved.index] : undefined;
  if (!resolved || !section?.createDocument) {
    return null;
  }
  const doc = await section.createDocument();
  const target = resolved.anchor(doc);
  if (!(target instanceof Element)) {
    return null;
  }
  const note = noteElement(target);
  if (!note) {
    return null;
  }
  const paragraphs = noteParagraphs(note);
  const length = paragraphs.reduce((total, paragraph) => total + paragraph.length, 0);
  return length > 0 && length <= maxNoteLength ? paragraphs : null;
}
