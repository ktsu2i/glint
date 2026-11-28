import { useEffect, useState } from "react";
import { savePageLayout } from "../api";
import type { BookFile, BookFormat, PageLayout } from "../../../shared/api/books";
import { getPageLayoutDefaults } from "../../../shared/api/settings";

const fallbackLayouts: Record<BookFormat, PageLayout> = { pdf: "single", epub: "spread" };

function ownLayoutOf(book: BookFile | null): PageLayout | null {
  const layout = book?.pageLayout;
  return layout === "single" || layout === "spread" ? layout : null;
}

async function loadDefaultLayout(format: BookFormat): Promise<PageLayout> {
  try {
    return (await getPageLayoutDefaults())[format];
  } catch (reason) {
    console.warn("Loading the default page layout failed", reason);
    return fallbackLayouts[format];
  }
}

// A book opens in the layout it was last switched to. Until the reader
// switches it, or after the default changes in the settings, the book follows
// the default layout of its format. `initial` settles on the layout the book
// opens in, for readers that need it before they first lay out pages.
export function usePageLayout(book: BookFile | null, format: BookFormat) {
  const bookId = book?.id;
  const [ownLayout, setOwnLayout] = useState(() => ownLayoutOf(book));
  const [defaultLayout, setDefaultLayout] = useState(fallbackLayouts[format]);
  const [initial] = useState(() => {
    const own = ownLayoutOf(book);
    return own === null ? loadDefaultLayout(format) : Promise.resolve(own);
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const layout = await initial;
      if (active) setDefaultLayout(layout);
    };
    void load();
    return () => {
      active = false;
    };
  }, [initial]);

  function changeLayout(next: PageLayout) {
    setOwnLayout(next);
    if (!bookId) return;
    savePageLayout(bookId, next).catch((reason: unknown) => {
      console.warn("Saving the page layout failed", reason);
    });
  }

  return { layout: ownLayout ?? defaultLayout, initial, changeLayout };
}
