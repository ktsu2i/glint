import { shortcutHintsStore } from "../api/settingStores";
import { useLoadedStore } from "../lib/loadedStore";

/** Whether buttons show the keys of their shortcuts, following the settings. */
export function useShortcutHintsShown(): boolean {
  return useLoadedStore(shortcutHintsStore).value;
}
