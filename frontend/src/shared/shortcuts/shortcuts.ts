/**
 * A key and its modifiers as the settings store them: optional `Mod+` (⌘, or Ctrl), `Alt+`
 * (⌥), and `Shift+` prefixes in that order, then the key, such as `Mod+Shift+F`, `PageDown`,
 * or `Mod++`. A key press turns into the same text, so matching is comparing the two.
 */
export type Shortcut = string;

type ParsedShortcut = { mod: boolean; alt: boolean; shift: boolean; key: string };

// Keys that only modify others, and keys that do not say which key was pressed.
const ignoredKeys = new Set([
  "Alt",
  "AltGraph",
  "CapsLock",
  "Control",
  "Dead",
  "Fn",
  "FnLock",
  "Hyper",
  "Meta",
  "OS",
  "Process",
  "Shift",
  "Super",
  "Unidentified",
]);

function isLetter(key: string): boolean {
  return key.length === 1 && key.toLowerCase() !== key.toUpperCase();
}

function keyName(event: KeyboardEvent): string | null {
  const { key } = event;
  if (key === "" || ignoredKeys.has(key)) {
    return null;
  }
  // Option changes the character a key types on a Mac (Option+F types ƒ), so name the key.
  if (event.altKey) {
    const code = /^(?:Key|Digit)([A-Z0-9])$/.exec(event.code)?.[1];
    if (code !== undefined) {
      return code;
    }
  }
  if (key === " ") {
    return "Space";
  }
  return isLetter(key) ? key.toUpperCase() : key;
}

/** The shortcut a key press makes, or null for a modifier alone or a key typed into an IME. */
export function shortcutFromEvent(event: KeyboardEvent): Shortcut | null {
  if (event.isComposing) {
    return null;
  }
  const key = keyName(event);
  if (key === null) {
    return null;
  }
  const parts: string[] = [];
  // ⌘ and Ctrl count as one, as in the app menu's CmdOrCtrl.
  if (event.metaKey || event.ctrlKey) {
    parts.push("Mod");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  // Shift already shows in the symbol it types (Shift+= types + on a US keyboard, Shift+- types
  // = on a JIS one), so it counts only with letters and named keys.
  if (event.shiftKey && (key.length > 1 || isLetter(key))) {
    parts.push("Shift");
  }
  parts.push(key);
  return parts.join("+");
}

export function parseShortcut(shortcut: Shortcut): ParsedShortcut {
  let key = shortcut;
  const has = (prefix: string) => {
    if (key.length > prefix.length && key.startsWith(prefix)) {
      key = key.slice(prefix.length);
      return true;
    }
    return false;
  };
  const mod = has("Mod+");
  const alt = has("Alt+");
  const shift = has("Shift+");
  return { mod, alt, shift, key };
}

/** Whether the shortcut needs ⌘ or ⌥, so it cannot be typed into a text field. */
export function hasCommandModifier(shortcut: Shortcut): boolean {
  const { mod, alt } = parseShortcut(shortcut);
  return mod || alt;
}

export function matchesShortcut(event: KeyboardEvent, shortcuts: readonly Shortcut[]): boolean {
  const pressed = shortcutFromEvent(event);
  return pressed !== null && shortcuts.includes(pressed);
}

const keySymbols: Partial<Record<string, string>> = {
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  Backspace: "⌫",
  Delete: "⌦",
  End: "End",
  Enter: "↩",
  Escape: "⎋",
  Home: "Home",
  PageDown: "Page Down",
  PageUp: "Page Up",
  Tab: "⇥",
  "-": "−",
};

/** The shortcut as a Mac menu shows it, such as ⇧⌘F. */
export function formatShortcut(shortcut: Shortcut): string {
  const { mod, alt, shift, key } = parseShortcut(shortcut);
  return `${alt ? "⌥" : ""}${shift ? "⇧" : ""}${mod ? "⌘" : ""}${keySymbols[key] ?? key}`;
}

/** The shortcut for aria-keyshortcuts, such as Meta+Shift+F. */
export function ariaShortcut(shortcut: Shortcut): string {
  const { mod, alt, shift, key } = parseShortcut(shortcut);
  const parts = [mod && "Meta", alt && "Alt", shift && "Shift", key === "+" ? "Plus" : key];
  return parts.filter(Boolean).join("+");
}
