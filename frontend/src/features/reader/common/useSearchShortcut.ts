import { useCallback, useEffect, type RefObject } from "react";
import type { ReaderPanel } from "./ReaderTopBar";

// Toggles the search panel on Cmd/Ctrl+F and focuses the search input whenever the panel opens.
// Returns a keydown handler that reports whether it consumed the event, so each reader can call it
// from its own listeners (the EPUB reader also receives keys from the book iframe).
export function useSearchShortcut(
  openPanel: ReaderPanel | null,
  togglePanel: (panel: ReaderPanel) => void,
  inputRef: RefObject<HTMLInputElement | null>,
): (event: KeyboardEvent) => boolean {
  useEffect(() => {
    if (openPanel !== "search") {
      return;
    }
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [openPanel, inputRef]);

  return useCallback(
    (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "f") {
        return false;
      }
      event.preventDefault();
      togglePanel("search");
      return true;
    },
    [togglePanel],
  );
}
