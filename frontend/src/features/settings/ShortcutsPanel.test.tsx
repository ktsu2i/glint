import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getShortcutBindings: vi.fn(),
  saveShortcutBindings: vi.fn(),
}));
const events = vi.hoisted(() => ({
  shortcuts: [] as Array<(bindings: Record<string, string[]>) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("../../shared/api/events", () => ({
  onAppearanceChanged: () => () => {},
  onAccentChanged: () => () => {},
  onIconChanged: () => () => {},
  onReadAloudChanged: () => () => {},
  onShortcutsChanged: (callback: (bindings: Record<string, string[]>) => void) => {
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
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Add a key for Add a book" })).toHaveProperty(
      "disabled",
      false,
    ),
  );
}

function row(label: string) {
  return screen.getByRole("group", { name: label });
}

function keysOf(label: string) {
  return within(row(label))
    .queryAllByText((_, element) => element?.tagName === "KBD")
    .map((element) => element.textContent);
}

async function press(init: KeyboardEventInit) {
  await act(async () => {
    fireEvent.keyDown(window, init);
  });
}

describe("ShortcutsPanel", () => {
  it("shows the keys of every action, grouped by screen", async () => {
    await renderPanel();

    expect(screen.getByRole("heading", { name: "Library" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Reader" })).toBeTruthy();
    expect(keysOf("Search the library")).toEqual(["⌘F"]);
    expect(keysOf("Turn to the right page")).toEqual(["→"]);
    expect(keysOf("Zoom in (PDF)")).toEqual(["⌘+", "⌘=", "⌘;"]);
    expect(screen.queryByRole("button", { name: /Use the default keys/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Restore All Defaults" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("records a pressed key and saves it with the others", async () => {
    await renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Add a key for Next page" }));
    const recording = screen.getByRole("button", { name: "Stop recording a key" });
    expect(recording.getAttribute("aria-pressed")).toBe("true");
    expect(recording.textContent).toBe("Press keys…");
    // A modifier alone waits for the key.
    await press({ key: "Shift", shiftKey: true });
    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
    await press({ key: " " });

    expect(backend.saveShortcutBindings).toHaveBeenCalledWith({
      "reader.nextPage": ["PageDown", "Space"],
    });
    expect(keysOf("Next page")).toEqual(["Page Down", "Space"]);
    expect(screen.queryByRole("button", { name: "Stop recording a key" })).toBeNull();
    expect(screen.getByRole("button", { name: "Use the default keys for Next page" })).toBeTruthy();
  });

  it("ignores key presses while not recording", async () => {
    await renderPanel();

    await press({ key: "j" });

    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
  });

  it("stops recording on Escape or a second click without saving", async () => {
    await renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Add a key for Next page" }));
    await press({ key: "Escape" });
    expect(screen.queryByRole("button", { name: "Stop recording a key" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Add a key for Next page" }));
    fireEvent.click(screen.getByRole("button", { name: "Stop recording a key" }));
    expect(screen.queryByRole("button", { name: "Stop recording a key" })).toBeNull();
    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
  });

  it("refuses reserved keys and keys another action in the screen uses", async () => {
    await renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Add a key for Go back after a jump" }));
    await press({ key: ",", metaKey: true });
    expect(screen.getByRole("alert").textContent).toBe("⌘, can't be changed.");

    await press({ key: "f", metaKey: true });
    expect(screen.getByRole("alert").textContent).toBe(
      "⌘F is already used for “Search in the book”.",
    );
    expect(screen.getByRole("button", { name: "Stop recording a key" })).toBeTruthy();

    // The library's ⌘F does not stop the reader from using it.
    await press({ key: "ArrowLeft", metaKey: true });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(backend.saveShortcutBindings).toHaveBeenCalledWith({
      "reader.back": ["Mod+[", "Mod+ArrowLeft"],
    });
  });

  it("does not add a key the action already has", async () => {
    await renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Add a key for Next page" }));
    await press({ key: "PageDown" });

    expect(backend.saveShortcutBindings).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Stop recording a key" })).toBeNull();
  });

  it("removes keys, shows an action without any, and puts its defaults back", async () => {
    await renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "Remove ⌘O from Add a book" }));
    await waitFor(() => expect(within(row("Add a book")).getByText("None")).toBeTruthy());
    expect(backend.saveShortcutBindings).toHaveBeenLastCalledWith({ "library.addBook": [] });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Use the default keys for Add a book" }));
    });
    expect(backend.saveShortcutBindings).toHaveBeenLastCalledWith({});
    expect(keysOf("Add a book")).toEqual(["⌘O"]);
  });

  it("restores every default at once", async () => {
    backend.getShortcutBindings.mockResolvedValue({
      "reader.nextPage": ["Space"],
      "library.addBook": [],
    });
    await renderPanel();
    expect(keysOf("Next page")).toEqual(["Space"]);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Restore All Defaults" }));
    });

    expect(backend.saveShortcutBindings).toHaveBeenLastCalledWith({});
    expect(keysOf("Next page")).toEqual(["Page Down"]);
  });

  it("stops offering more keys at the limit", async () => {
    backend.getShortcutBindings.mockResolvedValue({
      "reader.nextPage": ["A", "B", "C", "D", "E", "F", "G", "H"],
    });
    await renderPanel();

    expect(screen.queryByRole("button", { name: "Add a key for Next page" })).toBeNull();
  });

  it("puts the keys back and shows why when saving fails", async () => {
    await renderPanel();
    backend.saveShortcutBindings.mockRejectedValue(new Error("disk full"));

    fireEvent.click(screen.getByRole("button", { name: "Add a key for Next page" }));
    await press({ key: " " });

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("disk full"));
    expect(keysOf("Next page")).toEqual(["Page Down"]);
  });

  it("follows keys saved in another window", async () => {
    await renderPanel();

    act(() => events.shortcuts.forEach((callback) => callback({ "reader.nextPage": ["J"] })));

    expect(keysOf("Next page")).toEqual(["J"]);
  });
});
