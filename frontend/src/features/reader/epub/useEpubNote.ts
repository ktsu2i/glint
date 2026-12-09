import { useCallback, useRef, useState, type RefObject } from "react";
import type { FoliateBook, FoliateLinkDetail, View } from "foliate-js/view.js";
import type { FloatingAnchor } from "../common/HighlightToolbars";
import { rangeAnchor } from "./epubDom";
import { isNoteReference, loadNote } from "./footnote";

export type OpenNote = { anchor: FloatingAnchor; href: string; paragraphs: string[] };

async function readNote(book: FoliateBook, href: string): Promise<string[] | null> {
  try {
    return await loadNote(book, href);
  } catch (reason) {
    console.warn("Reading the note failed", reason);
    return null;
  }
}

/**
 * Shows the note a note reference points to next to the reference, instead of moving
 * the reader to it. A link whose note cannot be read is followed as usual.
 */
export function useEpubNote(readerRef: RefObject<HTMLElement | null>) {
  const [note, setNote] = useState<OpenNote | null>(null);
  // Counts requests, so a note that loads after another link or a close is dropped.
  const requestRef = useRef(0);

  /**
   * Returns whether the link is a note reference. Its note then opens, or when the note
   * cannot be read, the view follows the link after beforeFollow.
   */
  const open = useCallback(
    (view: View, { a, href }: FoliateLinkDetail, beforeFollow: () => void): boolean => {
      const book = view.book;
      if (!book || !isNoteReference(a)) {
        return false;
      }
      const range = a.ownerDocument.createRange();
      range.selectNode(a);
      const anchor = rangeAnchor(range, readerRef.current);
      const request = ++requestRef.current;
      void (async () => {
        const paragraphs = await readNote(book, href);
        if (request !== requestRef.current) {
          return;
        }
        if (paragraphs && anchor) {
          setNote({ anchor, href, paragraphs });
        } else {
          beforeFollow();
          void view.goTo(href);
        }
      })();
      return true;
    },
    [readerRef],
  );

  const close = useCallback(() => {
    requestRef.current += 1;
    setNote(null);
  }, []);

  return { note, open, close };
}
