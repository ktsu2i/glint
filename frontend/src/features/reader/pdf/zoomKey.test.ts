import { describe, expect, it } from "vite-plus/test";
import { zoomKey } from "./zoomKey";

function key(init: KeyboardEventInit) {
  return new KeyboardEvent("keydown", init);
}

describe("zoomKey", () => {
  it("reads Cmd and Ctrl with +, -, 0, and 2", () => {
    expect(zoomKey(key({ key: "=", metaKey: true }))).toBe("in");
    expect(zoomKey(key({ key: "+", metaKey: true, shiftKey: true }))).toBe("in");
    expect(zoomKey(key({ key: ";", metaKey: true }))).toBe("in");
    expect(zoomKey(key({ key: "-", ctrlKey: true }))).toBe("out");
    expect(zoomKey(key({ key: "0", metaKey: true }))).toBe("fit-page");
    expect(zoomKey(key({ key: "2", metaKey: true }))).toBe("fit-width");
  });

  it("ignores other keys and modifiers", () => {
    expect(zoomKey(key({ key: "=" }))).toBeNull();
    expect(zoomKey(key({ key: "=", metaKey: true, altKey: true }))).toBeNull();
    expect(zoomKey(key({ key: "f", metaKey: true }))).toBeNull();
  });
});
