import { useCallback } from "react";
import type { ReaderPanel } from "./ReaderTopBar";

// Toggles the search panel on Cmd/Ctrl+F. Returns a keydown handler that reports whether it
// consumed the event, so each reader can call it from its own listeners (the EPUB reader also
// receives keys from the book iframe). The panel focuses its input when it opens.
export function useSearchShortcut(
  togglePanel: (panel: ReaderPanel) => void,
): (event: KeyboardEvent) => boolean {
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
