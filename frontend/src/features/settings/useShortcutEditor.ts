import { useState } from "react";
import { saveShortcutBindings, type ShortcutBindings } from "../../shared/api/settings";
import { shortcutsStore } from "../../shared/api/settingStores";
import { useEventListener } from "../../shared/lib/useEventListener";
import {
  defaultShortcuts,
  reservedShortcuts,
  resolveKeymap,
  shortcutActions,
  shortcutConflict,
  type ShortcutAction,
} from "../../shared/shortcuts/keymap";
import { shortcutFromEvent, type Shortcut } from "../../shared/shortcuts/shortcuts";
import { useSavedSetting } from "./useSavedSetting";

/** Why a recorded key was not used. */
export type ShortcutRefusal =
  | { kind: "reserved"; shortcut: Shortcut }
  | { kind: "taken"; shortcut: Shortcut; by: ShortcutAction };

/**
 * Edits the keyboard shortcuts: records a new key for an action, takes an action's key away,
 * and puts actions back to their default keys. Each change is saved at once.
 */
export function useShortcutEditor() {
  const saved = useSavedSetting<ShortcutBindings>({
    store: shortcutsStore,
    save: saveShortcutBindings,
    loadError: "error.loadShortcuts",
    saveError: "error.saveShortcuts",
  });
  const bindings = saved.value;
  const keymap = resolveKeymap(bindings);
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [refusal, setRefusal] = useState<ShortcutRefusal | null>(null);

  function change(action: ShortcutAction, shortcut: Shortcut) {
    void saved.change({ ...bindings, [action]: shortcut });
  }

  function record(action: ShortcutAction | null) {
    setRecording(action);
    setRefusal(null);
  }

  // While recording, the next key press replaces the action's key.
  useEventListener(window, "keydown", (event) => {
    if (recording === null) {
      return;
    }
    const shortcut = shortcutFromEvent(event);
    if (shortcut === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (shortcut === "Escape") {
      record(null);
      return;
    }
    if (reservedShortcuts.has(shortcut)) {
      setRefusal({ kind: "reserved", shortcut });
      return;
    }
    const taken = shortcutConflict(keymap, recording, shortcut);
    if (taken) {
      setRefusal({ kind: "taken", shortcut, by: taken });
      return;
    }
    if (keymap[recording] !== shortcut) {
      change(recording, shortcut);
    }
    record(null);
  });

  function reset(action: ShortcutAction) {
    const { [action]: _, ...rest } = bindings;
    void saved.change(rest);
  }

  // A key changed back to the default by hand counts as the default.
  function isCustomized(action: ShortcutAction) {
    return keymap[action] !== defaultShortcuts[action];
  }

  return {
    keymap,
    busy: saved.busy,
    error: saved.error,
    recording,
    refusal,
    record,
    clear: (action: ShortcutAction) => change(action, ""),
    reset,
    resetAll: () => void saved.change({}),
    isCustomized,
    hasCustomized: shortcutActions.some((action) => isCustomized(action)),
  };
}
