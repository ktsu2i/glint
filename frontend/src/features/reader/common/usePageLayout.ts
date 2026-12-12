import { useState } from "react";
import { savePageLayout } from "../api";
import type { BookFile, PageLayout } from "../../../shared/api/books";

function ownLayoutOf(book: BookFile): PageLayout | null {
  const layout = book.pageLayout;
  return layout === "single" || layout === "spread" ? layout : null;
}

// A book opens in the layout it was last switched to, otherwise the default.
// `initial` is the layout it opened in, for readers that lay out pages once.
export function usePageLayout(book: BookFile, defaultLayout: PageLayout) {
  const bookId = book.id;
  const [ownLayout, setOwnLayout] = useState(() => ownLayoutOf(book));
  const layout = ownLayout ?? defaultLayout;
  const [initial] = useState(layout);

  function changeLayout(next: PageLayout) {
    setOwnLayout(next);
    savePageLayout(bookId, next).catch((reason: unknown) => {
      console.warn("Saving the page layout failed", reason);
    });
  }

  return { layout, initial, changeLayout };
}
