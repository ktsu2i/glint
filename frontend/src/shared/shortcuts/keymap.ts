import { isEditableTarget } from "../lib/editableTarget";
import {
  ariaShortcut,
  formatShortcut,
  hasCommandModifier,
  shortcutFromEvent,
  type Shortcut,
} from "./shortcuts";

/** The actions the user can give a key, with the key each starts with. */
export const defaultShortcuts = {
  "library.search": "Mod+F",
  "library.toggleSidebar": "Mod+B",
  "library.newCollection": "Mod+N",
  "library.addBook": "Mod+O",
  "reader.nextPage": "PageDown",
  "reader.previousPage": "PageUp",
  // Left and right turn toward that side, which is backward in a right-to-left book.
  "reader.pageLeft": "ArrowLeft",
  "reader.pageRight": "ArrowRight",
  "reader.search": "Mod+F",
  "reader.toc": "Mod+Shift+T",
  "reader.bookmarks": "Mod+Shift+B",
  "reader.highlights": "Mod+Shift+H",
  "reader.bookmarkPage": "Mod+D",
  "reader.readAloud": "Mod+Shift+R",
  "reader.viewMenu": "Mod+Shift+L",
  "reader.back": "Mod+[",
  "reader.forward": "Mod+]",
  "reader.zoomIn": "Mod++",
  "reader.zoomOut": "Mod+-",
  "reader.fitPage": "Mod+0",
  "reader.fitWidth": "Mod+2",
  "reader.saveNote": "Mod+Enter",
} satisfies Record<string, Shortcut>;

export type ShortcutAction = keyof typeof defaultShortcuts;

/** The key of every action; an empty key means the action has none. */
export type Keymap = Record<ShortcutAction, Shortcut>;

/** The keys the user chose, by action; actions left out keep their defaults. */
export type ShortcutOverrides = Partial<Record<string, Shortcut>>;

function isShortcutAction(name: string): name is ShortcutAction {
  return Object.hasOwn(defaultShortcuts, name);
}

export const shortcutActions: readonly ShortcutAction[] = Object.keys(defaultShortcuts).filter(
  (name) => isShortcutAction(name),
);

/**
 * Keys that also count as another. ⌘= zooms in on a US keyboard, where + needs Shift, and ⌘;
 * is the same key on a JIS keyboard, where browsers take it for zooming in too.
 */
const shortcutAliases: Partial<Record<Shortcut, readonly Shortcut[]>> = {
  "Mod++": ["Mod+=", "Mod+;"],
};

/** Every press that a key answers to: the key itself and the keys that count as it. */
export function pressesFor(shortcut: Shortcut): readonly Shortcut[] {
  return shortcut === "" ? [] : [shortcut, ...(shortcutAliases[shortcut] ?? [])];
}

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
  const keymap: Keymap = { ...defaultShortcuts };
  for (const action of shortcutActions) {
    const chosen = overrides[action];
    if (chosen !== undefined) {
      keymap[action] = chosen;
    }
  }
  return keymap;
}

/** The action in the same screen whose key already answers to one of the shortcut's presses. */
export function shortcutConflict(
  keymap: Keymap,
  action: ShortcutAction,
  shortcut: Shortcut,
): ShortcutAction | null {
  const scope = scopeOf(action);
  const presses = pressesFor(shortcut);
  return (
    shortcutActions.find(
      (other) =>
        other !== action &&
        scopeOf(other) === scope &&
        pressesFor(keymap[other]).some((press) => presses.includes(press)),
    ) ?? null
  );
}

/** Whether the key press answers to the action's key. */
export function matchesAction(
  event: KeyboardEvent,
  keymap: Keymap,
  action: ShortcutAction,
): boolean {
  const pressed = shortcutFromEvent(event);
  return pressed !== null && pressesFor(keymap[action]).includes(pressed);
}

/**
 * The first of the actions whose key the press matches. A key without ⌘ or ⌥ is left to the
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
  return actions.find((action) => pressesFor(keymap[action]).includes(pressed)) ?? null;
}

/**
 * How to show an action's key: as a hint, and with the keys that count as it for
 * aria-keyshortcuts. Undefined when the action has no key.
 */
export function shortcutHint(
  keymap: Keymap,
  action: ShortcutAction,
): { label: string; aria: string } | undefined {
  const shortcut = keymap[action];
  if (shortcut === "") {
    return undefined;
  }
  return {
    label: formatShortcut(shortcut),
    aria: pressesFor(shortcut)
      .map((press) => ariaShortcut(press))
      .join(" "),
  };
}
