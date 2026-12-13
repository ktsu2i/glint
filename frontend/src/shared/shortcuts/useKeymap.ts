import { useMemo } from "react";
import { shortcutsStore } from "../api/settingStores";
import { useLoadedStore } from "../lib/loadedStore";
import { resolveKeymap, type Keymap } from "./keymap";

/** The keys of every action, following changes saved in the settings. */
export function useKeymap(): Keymap {
  const { value } = useLoadedStore(shortcutsStore);
  return useMemo(() => resolveKeymap(value), [value]);
}
