import { isEditableTarget } from "../lib/editableTarget";
import {
  ariaShortcut,
  formatShortcut,
  hasCommandModifier,
  shortcutFromEvent,
  type Shortcut,
} from "./shortcuts";

/** The actions the user can give keys, with the keys they start with. */
export const defaultShortcuts = {
  "library.search": ["Mod+F"],
  "library.toggleSidebar": ["Mod+B"],
  "library.newCollection": ["Mod+N"],
  "library.addBook": ["Mod+O"],
  "reader.nextPage": ["PageDown"],
  "reader.previousPage": ["PageUp"],
  // Left and right turn toward that side, which is backward in a right-to-left book.
  "reader.pageLeft": ["ArrowLeft"],
  "reader.pageRight": ["ArrowRight"],
  "reader.search": ["Mod+F"],
  "reader.back": ["Mod+["],
  "reader.forward": ["Mod+]"],
  // On a JIS keyboard + is Shift+;, and browsers also take ⌘; for zooming in there.
  "reader.zoomIn": ["Mod++", "Mod+=", "Mod+;"],
  "reader.zoomOut": ["Mod+-"],
  "reader.fitPage": ["Mod+0"],
  "reader.fitWidth": ["Mod+2"],
  "reader.saveNote": ["Mod+Enter"],
} satisfies Record<string, Shortcut[]>;

export type ShortcutAction = keyof typeof defaultShortcuts;

export type Keymap = Record<ShortcutAction, readonly Shortcut[]>;

/** The keys the user chose, by action; actions left out keep their defaults. */
export type ShortcutOverrides = Partial<Record<string, readonly Shortcut[]>>;

function isShortcutAction(name: string): name is ShortcutAction {
  return Object.hasOwn(defaultShortcuts, name);
}

export const shortcutActions: readonly ShortcutAction[] = Object.keys(defaultShortcuts).filter(
  (name) => isShortcutAction(name),
);

/** Where an action works: actions in one screen cannot share a key. */
export type ShortcutScope = "library" | "reader";

export function scopeOf(action: ShortcutAction): ShortcutScope {
  return action.startsWith("library.") ? "library" : "reader";
}

/**
 * Keys that stay as they are: Escape closes things, and the app menu and text editing own the
 * rest. ⌘, opens the settings.
 */
export const reservedShortcuts: ReadonlySet<Shortcut> = new Set([
  "Escape",
  "Mod+,",
  "Mod+Q",
  "Mod+W",
  "Mod+H",
  "Mod+M",
  "Mod+A",
  "Mod+C",
  "Mod+V",
  "Mod+X",
  "Mod+Z",
  "Mod+Shift+Z",
]);

export function resolveKeymap(overrides: ShortcutOverrides): Keymap {
  const keymap = { ...defaultShortcuts } as Keymap;
  for (const action of shortcutActions) {
    const chosen = overrides[action];
    if (chosen) {
      keymap[action] = chosen;
    }
  }
  return keymap;
}

/** The action in the same screen that already uses the shortcut, if any. */
export function shortcutConflict(
  keymap: Keymap,
  action: ShortcutAction,
  shortcut: Shortcut,
): ShortcutAction | null {
  const scope = scopeOf(action);
  return (
    shortcutActions.find(
      (other) => other !== action && scopeOf(other) === scope && keymap[other].includes(shortcut),
    ) ?? null
  );
}

/**
 * The first of the actions whose keys the press matches. A key without ⌘ or ⌥ is left to the
 * text field it was typed into.
 */
export function actionForEvent<A extends ShortcutAction>(
  event: KeyboardEvent,
  keymap: Keymap,
  actions: readonly A[],
): A | null {
  const pressed = shortcutFromEvent(event);
  if (pressed === null || (!hasCommandModifier(pressed) && isEditableTarget(event.target))) {
    return null;
  }
  return actions.find((action) => keymap[action].includes(pressed)) ?? null;
}

/**
 * How to show an action's keys: its first key as a hint, and every key for
 * aria-keyshortcuts. Undefined when the action has no keys.
 */
export function shortcutHint(
  keymap: Keymap,
  action: ShortcutAction,
): { label: string; aria: string } | undefined {
  const keys = keymap[action];
  const [first] = keys;
  if (first === undefined) {
    return undefined;
  }
  return { label: formatShortcut(first), aria: keys.map((key) => ariaShortcut(key)).join(" ") };
}
