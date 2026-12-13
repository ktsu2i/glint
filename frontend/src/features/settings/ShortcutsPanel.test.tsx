import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getShortcutBindings: vi.fn(),
  saveShortcutBindings: vi.fn(),
}));
const events = vi.hoisted(() => ({
  shortcuts: [] as Array<(bindings: Record<string, string>) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("../../shared/api/events", () => ({
  onAppearanceChanged: () => () => {},
  onAccentChanged: () => () => {},
  onIconChanged: () => () => {},
  onReadAloudChanged: () => () => {},
  onShortcutsChanged: (callback: (bindings: Record<string, string>) => void) => {
    events.shortcuts.push(callback);
    return () => {};
  },
}));

import { I18nProvider } from "../../shared/i18n/i18n";
import { ShortcutsPanel } from "./ShortcutsPanel";

beforeEach(() => {
  vi.clearAllMocks();
  events.shortcuts = [];
  backend.getShortcutBindings.mockResolvedValue({});
  backend.saveShortcutBindings.mockImplementation(async (bindings: unknown) => bindings);
});

async function renderPanel() {
  render(
    <I18nProvider initialLanguage="en">
      <ShortcutsPanel />
    </I18nProvider>,
  );
  await waitFor(() => expect(keyButton("Add a book")).toHaveProperty("disabled", false));
}

function keyButton(action: string) {
  return screen.getByRole("button", { name: `Change the key for ${action}` });
}

function keyOf(action: string) {
  return keyButton(action).textContent;
}

async function press(init: KeyboardEventInit) {
  await act(async () => {
    fireEvent.keyDown(window, init);
  });
}

describe("ShortcutsPanel", () => {
  it("shows the key of every action, grouped by screen", async () => {
    await renderPanel();

    expect(screen.getByRole("heading", { name: "Library" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Reader" })).toBeTruthy();
    expect(keyOf("Search the library")).toBe("⌘F");
    expect(keyOf("Turn to the right page")).toBe("→");
    expect(keyOf("Zoom in (PDF)")).toBe("⌘+");
    expect(
      within(screen.getByRole("group", { name: "Next page" })).getAllByRole("button"),
    ).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Use the default keys/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Restore All Defaults" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("replaces an action's key with the next key pressed", async () => {
    await renderPanel();

    fireEvent.click(keyButton("Next page"));
    expect(keyButton("Next page").getAttribute("aria-pressed")).toBe("true");
    expect(keyOf("Next page")).toBe("Press keys…");
    expect(screen.queryByRole("button", { name: "Remove the key for Next page" })).toBeNull();
    // A modifier alone waits for the key.
    await press({ key: "Shift", shiftKey: true });
    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
    await press({ key: " " });

    expect(backend.saveShortcutBindings).toHaveBeenCalledWith({ "reader.nextPage": "Space" });
    expect(keyOf("Next page")).toBe("Space");
    expect(keyButton("Next page").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Use the default key for Next page" })).toBeTruthy();
    expect(keyButton("Next page").dataset.customized).toBe("true");
    expect(keyButton("Previous page").dataset.customized).toBeUndefined();
  });

  it("treats a key changed back to the default by hand as the default", async () => {
    backend.getShortcutBindings.mockResolvedValue({ "reader.nextPage": "Space" });
    await renderPanel();
    expect(keyButton("Next page").dataset.customized).toBe("true");

    fireEvent.click(keyButton("Next page"));
    await press({ key: "PageDown" });

    expect(backend.saveShortcutBindings).toHaveBeenCalledWith({ "reader.nextPage": "PageDown" });
    expect(keyButton("Next page").dataset.customized).toBeUndefined();
    expect(screen.queryByRole("button", { name: "Use the default key for Next page" })).toBeNull();
    expect(screen.getByRole("button", { name: "Restore All Defaults" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("ignores key presses while not recording", async () => {
    await renderPanel();

    await press({ key: "j" });

    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
  });

  it("stops recording on Escape or a second click without saving", async () => {
    await renderPanel();

    fireEvent.click(keyButton("Next page"));
    await press({ key: "Escape" });
    expect(keyOf("Next page")).toBe("Page Down");

    fireEvent.click(keyButton("Next page"));
    fireEvent.click(keyButton("Next page"));
    expect(keyOf("Next page")).toBe("Page Down");
    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
  });

  it("refuses reserved keys and keys another action in the screen answers to", async () => {
    await renderPanel();

    fireEvent.click(keyButton("Go back after a jump"));
    await press({ key: ",", metaKey: true });
    expect(screen.getByRole("alert").textContent).toBe("⌘, can't be changed.");

    await press({ key: "=", metaKey: true });
    expect(screen.getByRole("alert").textContent).toBe("⌘= is already used for “Zoom in (PDF)”.");
    expect(keyOf("Go back after a jump")).toBe("Press keys…");

    // The library's ⌘B does not stop the reader from using it.
    await press({ key: "b", metaKey: true });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(backend.saveShortcutBindings).toHaveBeenCalledWith({ "reader.back": "Mod+B" });
    expect(keyOf("Go back after a jump")).toBe("⌘B");
  });

  it("keeps the key when the same one is pressed", async () => {
    await renderPanel();

    fireEvent.click(keyButton("Next page"));
    await press({ key: "PageDown" });

    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
    expect(keyOf("Next page")).toBe("Page Down");
  });

  it("takes a key away and puts the default back", async () => {
    await renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Remove the key for Add a book" }));
    await waitFor(() => expect(keyOf("Add a book")).toBe("None"));
    expect(backend.saveShortcutBindings).toHaveBeenLastCalledWith({ "library.addBook": "" });
    expect(screen.queryByRole("button", { name: "Remove the key for Add a book" })).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Use the default key for Add a book" }));
    });
    expect(backend.saveShortcutBindings).toHaveBeenLastCalledWith({});
    expect(keyOf("Add a book")).toBe("⌘O");
  });

  it("restores every default at once", async () => {
    backend.getShortcutBindings.mockResolvedValue({
      "reader.nextPage": "Space",
      "library.addBook": "",
    });
    await renderPanel();
    expect(keyOf("Next page")).toBe("Space");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore All Defaults" }));
    });

    expect(backend.saveShortcutBindings).toHaveBeenLastCalledWith({});
    expect(keyOf("Next page")).toBe("Page Down");
  });

  it("puts the key back and shows why when saving fails", async () => {
    await renderPanel();
    backend.saveShortcutBindings.mockRejectedValue(new Error("disk full"));

    fireEvent.click(keyButton("Next page"));
    await press({ key: " " });

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("disk full"));
    expect(keyOf("Next page")).toBe("Page Down");
  });

  it("follows keys saved in another window", async () => {
    await renderPanel();

    act(() => events.shortcuts.forEach((callback) => callback({ "reader.nextPage": "J" })));

    expect(keyOf("Next page")).toBe("J");
  });
});
