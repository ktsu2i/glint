import { useState } from "react";
import { saveShortcutBindings, type ShortcutBindings } from "../../shared/api/settings";
import { shortcutsStore } from "../../shared/api/settingStores";
import { useEventListener } from "../../shared/lib/useEventListener";
import {
  reservedShortcuts,
  resolveKeymap,
  shortcutActions,
  shortcutConflict,
  type ShortcutAction,
} from "../../shared/shortcuts/keymap";
import { shortcutFromEvent, type Shortcut } from "../../shared/shortcuts/shortcuts";
import { useSavedSetting } from "./useSavedSetting";

/** Why a recorded key was not added. */
export type ShortcutRefusal =
  | { kind: "reserved"; shortcut: Shortcut }
  | { kind: "taken"; shortcut: Shortcut; by: ShortcutAction };

/** The most keys one action can have, as the backend allows. */
export const maxShortcutsPerAction = 8;

/**
 * Edits the keyboard shortcuts: records a key for an action, removes keys, and puts actions
 * back to their default keys. Each change is saved at once.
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

  function change(action: ShortcutAction, keys: readonly Shortcut[]) {
    void saved.change({ ...bindings, [action]: [...keys] });
  }

  function record(action: ShortcutAction | null) {
    setRecording(action);
    setRefusal(null);
  }

  // While recording, the next key press becomes the action's new key.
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
    if (!keymap[recording].includes(shortcut)) {
      change(recording, [...keymap[recording], shortcut]);
    }
    record(null);
  });

  function remove(action: ShortcutAction, shortcut: Shortcut) {
    change(
      action,
      keymap[action].filter((key) => key !== shortcut),
    );
  }

  function reset(action: ShortcutAction) {
    const { [action]: _, ...rest } = bindings;
    void saved.change(rest);
  }

  function isCustomized(action: ShortcutAction) {
    return bindings[action] !== undefined;
  }

  return {
    keymap,
    busy: saved.busy,
    error: saved.error,
    recording,
    refusal,
    record,
    remove,
    reset,
    resetAll: () => void saved.change({}),
    isCustomized,
    hasCustomized: shortcutActions.some((action) => isCustomized(action)),
  };
}
