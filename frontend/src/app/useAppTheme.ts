import { useLayoutEffect } from "react";
import { syncDocumentAccent, syncDocumentTheme } from "../features/settings/theme";
import { accentStore, themeStore } from "../shared/api/settingStores";
import { useLoadedStore } from "../shared/lib/loadedStore";

export function useAppTheme() {
  const theme = useLoadedStore(themeStore).value;
  const accent = useLoadedStore(accentStore).value;

  useLayoutEffect(() => syncDocumentTheme(theme), [theme]);
  useLayoutEffect(() => syncDocumentAccent(accent), [accent]);
}
