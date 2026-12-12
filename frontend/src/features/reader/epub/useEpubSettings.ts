import { useCallback, useEffect, useState } from "react";
import type { View } from "foliate-js/view.js";
import { getReaderSettings, saveReaderSettings, type ReaderSettings } from "../api";
import { onReaderSettingsChanged } from "../../../shared/api/events";
import type { PageLayout } from "../../../shared/api/books";
import {
  EPUB_MAX_FONT_SCALE,
  EPUB_MIN_FONT_SCALE,
  defaultReaderSettings,
  epubGap,
  epubStyles,
} from "./epubContent";
import { useDocumentTheme } from "./epubDom";

export async function loadReaderSettings(): Promise<ReaderSettings> {
  try {
    return await getReaderSettings();
  } catch (reason) {
    console.warn("Loading the reader settings failed", reason);
    return defaultReaderSettings;
  }
}

function persistReaderSettings(settings: ReaderSettings) {
  saveReaderSettings(settings).catch((reason: unknown) => {
    console.warn("Saving the reader settings failed", reason);
  });
}

export function useEpubSettings(view: View | null, layout: PageLayout) {
  const theme = useDocumentTheme();
  const [settings, setSettings] = useState(defaultReaderSettings);

  useEffect(() => {
    view?.renderer?.setStyles(epubStyles(settings, theme));
  }, [view, settings, theme]);

  // foliate-js lays the pages out again only when its size changes, so a new gap asks for it.
  useEffect(() => {
    const renderer = view?.renderer;
    if (!renderer || renderer.getAttribute("gap") === epubGap(settings.epubMargin)) {
      return;
    }
    renderer.setAttribute("gap", epubGap(settings.epubMargin));
    renderer.render();
  }, [view, settings.epubMargin]);

  // A spread shows two pages when the window is wide enough; a single page never does.
  useEffect(() => {
    view?.renderer?.setAttribute("max-column-count", layout === "spread" ? "2" : "1");
  }, [view, layout]);

  // The settings window saves these too, so follow its changes while the book is open.
  useEffect(
    () =>
      onReaderSettingsChanged(() => {
        void loadReaderSettings().then(setSettings);
      }),
    [],
  );

  const apply = useCallback((loaded: ReaderSettings) => {
    setSettings(loaded);
  }, []);

  function change(changes: Partial<ReaderSettings>) {
    const next = { ...settings, ...changes };
    next.epubFontScale = Math.min(
      EPUB_MAX_FONT_SCALE,
      Math.max(EPUB_MIN_FONT_SCALE, next.epubFontScale),
    );
    setSettings(next);
    persistReaderSettings(next);
  }

  return { settings, apply, change };
}
