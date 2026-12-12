import type { PageLayout } from "../../../shared/api/books";
import { getPageLayoutSettings, getReaderBarsSettings } from "../../../shared/api/settings";

/** The settings a reader needs before it first lays out a book. */
export type ReaderPreferences = {
  showBarsOnOpen: boolean;
  defaultLayout: PageLayout;
};

async function loadShowBarsOnOpen(): Promise<boolean> {
  try {
    return (await getReaderBarsSettings()).showOnOpen;
  } catch (reason) {
    console.warn("Loading the reader bars setting failed", reason);
    return true;
  }
}

async function loadDefaultLayout(): Promise<PageLayout> {
  try {
    return (await getPageLayoutSettings()).defaultLayout;
  } catch (reason) {
    console.warn("Loading the default page layout failed", reason);
    return "single";
  }
}

/** Starts loading the reader settings when a book is opened; the reader waits for them. */
export async function loadReaderPreferences(): Promise<ReaderPreferences> {
  const [showBarsOnOpen, defaultLayout] = await Promise.all([
    loadShowBarsOnOpen(),
    loadDefaultLayout(),
  ]);
  return { showBarsOnOpen, defaultLayout };
}
