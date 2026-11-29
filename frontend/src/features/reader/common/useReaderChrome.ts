import { useCallback, useEffect, useState, type SetStateAction } from "react";
import { getReaderBarsSettings } from "../../../shared/api/settings";
import { showWindowControls } from "./windowControls";

async function loadShowOnOpen(): Promise<boolean> {
  try {
    return (await getReaderBarsSettings()).showOnOpen;
  } catch (reason) {
    console.warn("Loading the reader bars setting failed", reason);
    return true;
  }
}

export function useReaderChrome({ panelOpen }: { panelOpen: boolean }) {
  // null until the setting loads, so hidden bars never flash in on open.
  const [chromeVisible, setChromeVisibleState] = useState<boolean | null>(null);
  const [topbarHovered, setTopbarHovered] = useState(false);
  const [topbarFocused, setTopbarFocused] = useState(false);
  const chromeShown = chromeVisible === true || panelOpen;
  const windowControlsShown = chromeShown || topbarHovered || topbarFocused;

  useEffect(() => {
    let active = true;
    const load = async () => {
      const show = await loadShowOnOpen();
      // Keep whatever the reader chose before the setting arrived.
      if (active) setChromeVisibleState((current) => current ?? show);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const setChromeVisible = useCallback((next: SetStateAction<boolean>) => {
    setChromeVisibleState((current) =>
      typeof next === "function" ? next(current ?? false) : next,
    );
  }, []);

  useEffect(() => {
    showWindowControls(windowControlsShown);
  }, [windowControlsShown]);

  useEffect(() => () => showWindowControls(true), []);

  return { chromeShown, setChromeVisible, setTopbarHovered, setTopbarFocused };
}
