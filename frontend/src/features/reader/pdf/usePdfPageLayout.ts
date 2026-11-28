import { useEffect, useState } from "react";
import { savePageLayout } from "../api";
import type { BookFile, PageLayout } from "../../../shared/api/books";
import { getPdfSettings } from "../../../shared/api/settings";

function ownLayoutOf(book: BookFile | null): PageLayout | null {
  const layout = book?.pageLayout;
  return layout === "single" || layout === "spread" ? layout : null;
}

// A PDF opens in the layout it was last switched to. Until the reader switches
// it, or after the default changes in the settings, the book follows the
// default layout.
export function usePdfPageLayout(book: BookFile | null) {
  const bookId = book?.id;
  const [ownLayout, setOwnLayout] = useState(() => ownLayoutOf(book));
  const [defaultLayout, setDefaultLayout] = useState<PageLayout>("single");
  const [followsDefault] = useState(() => ownLayoutOf(book) === null);

  useEffect(() => {
    if (!followsDefault) return;
    let active = true;
    const load = async () => {
      try {
        const settings = await getPdfSettings();
        if (active) setDefaultLayout(settings.defaultLayout);
      } catch (reason) {
        console.warn("Loading the default PDF layout failed", reason);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [followsDefault]);

  function changeLayout(next: PageLayout) {
    setOwnLayout(next);
    if (!bookId) return;
    savePageLayout(bookId, next).catch((reason: unknown) => {
      console.warn("Saving the page layout failed", reason);
    });
  }

  return { layout: ownLayout ?? defaultLayout, changeLayout };
}
