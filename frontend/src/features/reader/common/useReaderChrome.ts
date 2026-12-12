import { useEffect, useState } from "react";
import { showWindowControls } from "./windowControls";

export function useReaderChrome({
  panelOpen,
  showOnOpen,
}: {
  panelOpen: boolean;
  showOnOpen: boolean;
}) {
  const [chromeVisible, setChromeVisible] = useState(showOnOpen);
  const [topbarHovered, setTopbarHovered] = useState(false);
  const [topbarFocused, setTopbarFocused] = useState(false);
  const chromeShown = chromeVisible || panelOpen;
  const windowControlsShown = chromeShown || topbarHovered || topbarFocused;

  useEffect(() => {
    showWindowControls(windowControlsShown);
  }, [windowControlsShown]);

  useEffect(() => () => showWindowControls(true), []);

  return { chromeShown, setChromeVisible, setTopbarHovered, setTopbarFocused };
}
