import { describe, expect, it } from "vite-plus/test";
import {
  actionForEvent,
  defaultShortcuts,
  matchesAction,
  pressesFor,
  reservedShortcuts,
  resolveKeymap,
  scopeOf,
  shortcutActions,
  shortcutConflict,
  shortcutHint,
} from "./keymap";

function press(init: KeyboardEventInit, target?: EventTarget): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, ...init });
  if (target) {
    target.dispatchEvent(event);
  }
  return event;
}

describe("keymap", () => {
  it("lists every action with its scope", () => {
    expect(shortcutActions).toEqual(Object.keys(defaultShortcuts));
    expect(scopeOf("library.search")).toBe("library");
    expect(scopeOf("reader.search")).toBe("reader");
  });

  it("keeps the defaults for actions the user left alone", () => {
    const keymap = resolveKeymap({
      "reader.nextPage": "Space",
      "library.addBook": "",
      "reader.unknown": "X",
    });

    expect(keymap["reader.nextPage"]).toBe("Space");
    expect(keymap["library.addBook"]).toBe("");
    expect(keymap["reader.zoomIn"]).toBe("Mod++");
    expect(keymap).not.toHaveProperty("reader.unknown");
  });

  it("lets ⌘= and ⌘; zoom in along with ⌘+", () => {
    expect(pressesFor("Mod++")).toEqual(["Mod++", "Mod+=", "Mod+;"]);
    expect(pressesFor("Mod+F")).toEqual(["Mod+F"]);
    expect(pressesFor("")).toEqual([]);
  });

  it("finds the action in the same screen that already answers to a key", () => {
    const keymap = resolveKeymap({});

    expect(shortcutConflict(keymap, "reader.back", "Mod+F")).toBe("reader.search");
    expect(shortcutConflict(keymap, "reader.back", "Mod+=")).toBe("reader.zoomIn");
    expect(shortcutConflict(keymap, "library.addBook", "Mod+F")).toBe("library.search");
    expect(shortcutConflict(keymap, "reader.search", "Mod+F")).toBeNull();
    expect(shortcutConflict(keymap, "library.addBook", "PageDown")).toBeNull();
    expect(
      shortcutConflict(resolveKeymap({ "reader.fitWidth": "Mod+;" }), "reader.zoomIn", "Mod++"),
    ).toBe("reader.fitWidth");
  });

  it("keeps Escape and the settings key out of reach", () => {
    expect(reservedShortcuts.has("Escape")).toBe(true);
    expect(reservedShortcuts.has("Mod+,")).toBe(true);
  });

  it("finds the first action a press matches", () => {
    const keymap = resolveKeymap({ "reader.nextPage": "Space", "reader.back": "" });
    const actions = ["reader.search", "reader.nextPage", "reader.zoomIn", "reader.back"] as const;

    expect(actionForEvent(press({ key: " " }), keymap, actions)).toBe("reader.nextPage");
    expect(actionForEvent(press({ key: "f", metaKey: true }), keymap, actions)).toBe(
      "reader.search",
    );
    expect(actionForEvent(press({ key: ";", metaKey: true }), keymap, actions)).toBe(
      "reader.zoomIn",
    );
    expect(actionForEvent(press({ key: "[", metaKey: true }), keymap, actions)).toBeNull();
    expect(actionForEvent(press({ key: "PageDown" }), keymap, actions)).toBeNull();
    expect(actionForEvent(press({ key: "Shift" }), keymap, actions)).toBeNull();
  });

  it("leaves plain keys to text fields but not keys with ⌘", () => {
    const keymap = resolveKeymap({ "reader.nextPage": "Space", "reader.previousPage": "Mod+J" });
    const actions = ["reader.nextPage", "reader.previousPage"] as const;
    const field = document.createElement("input");
    document.body.append(field);

    expect(actionForEvent(press({ key: " " }, field), keymap, actions)).toBeNull();
    expect(actionForEvent(press({ key: "j", metaKey: true }, field), keymap, actions)).toBe(
      "reader.previousPage",
    );
    field.remove();
  });

  it("tells whether a press answers to an action's key", () => {
    const keymap = resolveKeymap({ "reader.saveNote": "" });

    expect(matchesAction(press({ key: "=", metaKey: true }), keymap, "reader.zoomIn")).toBe(true);
    expect(matchesAction(press({ key: "Enter", metaKey: true }), keymap, "reader.saveNote")).toBe(
      false,
    );
    expect(matchesAction(press({ key: "Meta" }), keymap, "reader.zoomIn")).toBe(false);
  });

  it("shows the key as a hint and every press it answers to for assistive tech", () => {
    const keymap = resolveKeymap({ "library.addBook": "" });

    expect(shortcutHint(keymap, "reader.zoomIn")).toEqual({
      label: "⌘+",
      aria: "Meta+Plus Meta+= Meta+;",
    });
    expect(shortcutHint(keymap, "reader.fitWidth")).toEqual({ label: "⌘2", aria: "Meta+2" });
    expect(shortcutHint(keymap, "library.addBook")).toBeUndefined();
  });
});
