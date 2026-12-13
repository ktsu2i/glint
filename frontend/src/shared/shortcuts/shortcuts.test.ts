import { describe, expect, it } from "vite-plus/test";
import {
  ariaShortcut,
  formatShortcut,
  hasCommandModifier,
  matchesShortcut,
  parseShortcut,
  shortcutFromEvent,
} from "./shortcuts";

function press(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent("keydown", init);
}

describe("shortcutFromEvent", () => {
  it.each([
    [{ key: "f", metaKey: true }, "Mod+F"],
    [{ key: "F", ctrlKey: true }, "Mod+F"],
    [{ key: "F", metaKey: true, shiftKey: true }, "Mod+Shift+F"],
    [{ key: "ArrowRight" }, "ArrowRight"],
    [{ key: "PageDown", shiftKey: true }, "Shift+PageDown"],
    [{ key: " " }, "Space"],
    [{ key: "Enter", metaKey: true }, "Mod+Enter"],
    [{ key: "[", metaKey: true }, "Mod+["],
    // Shift is part of the symbol it types.
    [{ key: "+", metaKey: true, shiftKey: true }, "Mod++"],
    [{ key: "=", metaKey: true, shiftKey: true }, "Mod+="],
    // Option types another character, so the key is named instead.
    [{ key: "ƒ", code: "KeyF", altKey: true }, "Alt+F"],
    [{ key: "¡", code: "Digit1", altKey: true, metaKey: true }, "Mod+Alt+1"],
    [{ key: "ArrowLeft", code: "ArrowLeft", altKey: true }, "Alt+ArrowLeft"],
  ])("reads %o as %s", (init, shortcut) => {
    expect(shortcutFromEvent(press(init))).toBe(shortcut);
  });

  it.each([{ key: "Meta", metaKey: true }, { key: "Shift" }, { key: "" }, { key: "Dead" }])(
    "ignores %o",
    (init) => {
      expect(shortcutFromEvent(press(init))).toBeNull();
    },
  );

  it("ignores keys typed into an IME", () => {
    expect(shortcutFromEvent(press({ key: "a", isComposing: true }))).toBeNull();
  });
});

describe("shortcuts", () => {
  it("parses the modifiers and the key", () => {
    expect(parseShortcut("Mod+Alt+Shift+K")).toEqual({
      mod: true,
      alt: true,
      shift: true,
      key: "K",
    });
    expect(parseShortcut("Mod++")).toEqual({ mod: true, alt: false, shift: false, key: "+" });
    expect(parseShortcut("Shift+")).toEqual({
      mod: false,
      alt: false,
      shift: false,
      key: "Shift+",
    });
  });

  it("tells keys that need ⌘ or ⌥ from plain ones", () => {
    expect(hasCommandModifier("Mod+F")).toBe(true);
    expect(hasCommandModifier("Alt+F")).toBe(true);
    expect(hasCommandModifier("Shift+F")).toBe(false);
    expect(hasCommandModifier("ArrowLeft")).toBe(false);
  });

  it("matches a press against any of the keys", () => {
    expect(matchesShortcut(press({ key: "Enter", metaKey: true }), ["Mod+Enter"])).toBe(true);
    expect(matchesShortcut(press({ key: "Enter" }), ["Mod+Enter"])).toBe(false);
    expect(matchesShortcut(press({ key: "Meta" }), ["Mod+Enter"])).toBe(false);
  });

  it("shows keys as a Mac menu does", () => {
    expect(formatShortcut("Mod+Alt+Shift+F")).toBe("⌥⇧⌘F");
    expect(formatShortcut("Mod+-")).toBe("⌘−");
    expect(formatShortcut("Mod+Enter")).toBe("⌘↩");
    expect(formatShortcut("PageDown")).toBe("Page Down");
    expect(formatShortcut("Space")).toBe("Space");
  });

  it("writes keys for aria-keyshortcuts", () => {
    expect(ariaShortcut("Mod+Alt+Shift+F")).toBe("Meta+Alt+Shift+F");
    expect(ariaShortcut("Mod++")).toBe("Meta+Plus");
    expect(ariaShortcut("ArrowLeft")).toBe("ArrowLeft");
  });
});
