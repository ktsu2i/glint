import { useSyncExternalStore } from "react";
import type { FloatingAnchor } from "../common/HighlightToolbars";
import type { EpubTheme } from "./epubContent";

function currentTheme(): EpubTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function followTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

export function useDocumentTheme(): EpubTheme {
  return useSyncExternalStore(followTheme, currentTheme);
}

export function rangeAnchor(range: Range, reader: HTMLElement | null): FloatingAnchor | null {
  const frame = range.startContainer.ownerDocument?.defaultView?.frameElement;
  if (!reader || !frame) {
    return null;
  }
  const box = range.getBoundingClientRect();
  const frameBox = frame.getBoundingClientRect();
  const readerBox = reader.getBoundingClientRect();
  return {
    x: frameBox.left + box.left + box.width / 2 - readerBox.left,
    top: frameBox.top + box.top - readerBox.top,
    bottom: frameBox.top + box.bottom - readerBox.top,
    width: readerBox.width,
  };
}
