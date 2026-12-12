import { useLayoutEffect } from "react";
import { syncDocumentAccent, syncDocumentTheme } from "../features/settings/theme";
import { accentStore, themeStore } from "../shared/api/settingStores";
import { useSettingStore } from "../shared/lib/settingStore";

export function useAppTheme() {
  const theme = useSettingStore(themeStore).value;
  const accent = useSettingStore(accentStore).value;

  useLayoutEffect(() => syncDocumentTheme(theme), [theme]);
  useLayoutEffect(() => syncDocumentAccent(accent), [accent]);
}
