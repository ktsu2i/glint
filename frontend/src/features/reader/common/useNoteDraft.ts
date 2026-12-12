import { useEffect, useEffectEvent, useState } from "react";

/**
 * The draft of a highlight's note while its editor is open, or null while it is closed. Every way
 * of closing keeps what was written: close saves it, and so does the toolbar going away (a click
 * on the page, a scroll, a page turn, closing the book). Only discard drops it.
 */
export function useNoteDraft(note: string, save: (draft: string) => Promise<boolean>) {
  const [draft, setDraft] = useState<string | null>(null);

  const saveOnUnmount = useEffectEvent(() => {
    if (draft !== null && draft !== note) {
      void save(draft);
    }
  });
  useEffect(() => () => saveOnUnmount(), []);

  return {
    draft,
    open: () => setDraft(note),
    change: (next: string) => setDraft(next),
    /** Saves the open draft and closes the editor; a failed save keeps it open. */
    async close(current: string) {
      if (current === note || (await save(current))) {
        setDraft(null);
        return true;
      }
      return false;
    },
    discard: () => setDraft(null),
  };
}
