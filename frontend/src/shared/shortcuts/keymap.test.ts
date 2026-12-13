import { describe, expect, it } from "vite-plus/test";
import {
  actionForEvent,
  defaultShortcuts,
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
      "reader.nextPage": ["Space"],
      "library.addBook": [],
      "reader.unknown": ["X"],
    });

    expect(keymap["reader.nextPage"]).toEqual(["Space"]);
    expect(keymap["library.addBook"]).toEqual([]);
    expect(keymap["reader.zoomIn"]).toEqual(["Mod++", "Mod+=", "Mod+;"]);
    expect(keymap).not.toHaveProperty("reader.unknown");
  });

  it("finds the action in the same screen that already uses a key", () => {
    const keymap = resolveKeymap({});

    expect(shortcutConflict(keymap, "reader.back", "Mod+F")).toBe("reader.search");
    expect(shortcutConflict(keymap, "library.addBook", "Mod+F")).toBe("library.search");
    expect(shortcutConflict(keymap, "reader.search", "Mod+F")).toBeNull();
    expect(shortcutConflict(keymap, "library.addBook", "PageDown")).toBeNull();
  });

  it("keeps Escape and the settings key out of reach", () => {
    expect(reservedShortcuts.has("Escape")).toBe(true);
    expect(reservedShortcuts.has("Mod+,")).toBe(true);
  });

  it("finds the first action a press matches", () => {
    const keymap = resolveKeymap({ "reader.nextPage": ["Space", "Mod+J"] });
    const actions = ["reader.search", "reader.nextPage"] as const;

    expect(actionForEvent(press({ key: " " }), keymap, actions)).toBe("reader.nextPage");
    expect(actionForEvent(press({ key: "f", metaKey: true }), keymap, actions)).toBe(
      "reader.search",
    );
    expect(actionForEvent(press({ key: "PageDown" }), keymap, actions)).toBeNull();
    expect(actionForEvent(press({ key: "Shift" }), keymap, actions)).toBeNull();
  });

  it("leaves plain keys to text fields but not keys with ⌘", () => {
    const keymap = resolveKeymap({ "reader.nextPage": ["Space", "Mod+J"] });
    const field = document.createElement("input");
    document.body.append(field);

    expect(actionForEvent(press({ key: " " }, field), keymap, ["reader.nextPage"])).toBeNull();
    expect(
      actionForEvent(press({ key: "j", metaKey: true }, field), keymap, ["reader.nextPage"]),
    ).toBe("reader.nextPage");
    field.remove();
  });

  it("shows the first key as a hint and every key for assistive tech", () => {
    const keymap = resolveKeymap({ "library.addBook": [] });

    expect(shortcutHint(keymap, "reader.zoomIn")).toEqual({
      label: "⌘+",
      aria: "Meta+Plus Meta+= Meta+;",
    });
    expect(shortcutHint(keymap, "library.addBook")).toBeUndefined();
  });
});
