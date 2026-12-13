import { describe, expect, it } from "vite-plus/test";
import { isEditableTarget } from "./editableTarget";

describe("isEditableTarget", () => {
  it("treats content editable elements and form fields as editable", () => {
    const editable = { tagName: "DIV", closest: () => null, isContentEditable: true };

    expect(isEditableTarget(editable as unknown as EventTarget)).toBe(true);
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true);
    expect(isEditableTarget(document.createElement("p"))).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});
