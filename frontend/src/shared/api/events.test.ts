import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const runtime = vi.hoisted(() => ({
  handlers: new Map<string, (event: { data: unknown }) => void>(),
  off: vi.fn(),
}));

vi.mock("@wailsio/runtime", () => ({
  Events: {
    On: (name: string, handler: (event: { data: unknown }) => void) => {
      runtime.handlers.set(name, handler);
      return runtime.off;
    },
  },
}));

import {
  onAccentChanged,
  onAppearanceChanged,
  onIconChanged,
  onLanguageChanged,
  onLibrarySettingsChanged,
  onReadAloudChanged,
  onReaderSettingsChanged,
  onShortcutHintsChanged,
  onShortcutsChanged,
} from "./events";

beforeEach(() => {
  runtime.handlers.clear();
  runtime.off.mockClear();
});

describe("settings events", () => {
  it("passes valid appearance changes and ignores malformed ones", () => {
    const callback = vi.fn();
    const off = onAppearanceChanged(callback);
    const handler = runtime.handlers.get("settings:appearance-changed")!;

    handler({ data: { theme: "dark" } });
    handler({ data: { theme: "sepia" } });
    handler({ data: null });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("dark");
    off();
    expect(runtime.off).toHaveBeenCalledOnce();
  });

  it("passes valid accent changes and ignores malformed ones", () => {
    const callback = vi.fn();
    onAccentChanged(callback);
    const handler = runtime.handlers.get("settings:accent-changed")!;

    handler({ data: { accent: "ember" } });
    handler({ data: { accent: "teal" } });
    handler({ data: undefined });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("ember");
  });

  it("passes saved app icons and ignores malformed ones", () => {
    const callback = vi.fn();
    onIconChanged(callback);
    const handler = runtime.handlers.get("settings:icon-changed")!;

    handler({ data: { icon: "gold-foil" } });
    handler({ data: { icon: "" } });
    handler({ data: { icon: 3 } });
    handler({ data: null });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("gold-foil");
  });

  it("passes valid language changes and ignores malformed ones", () => {
    const callback = vi.fn();
    onLanguageChanged(callback);
    const handler = runtime.handlers.get("settings:language-changed")!;

    handler({ data: { language: "ja" } });
    handler({ data: { language: "fr" } });
    handler({ data: "ja" });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("ja");
  });

  it("passes valid read aloud changes and ignores malformed ones", () => {
    const callback = vi.fn();
    onReadAloudChanged(callback);
    const handler = runtime.handlers.get("settings:read-aloud-changed")!;

    handler({ data: { voice: "Kyoko", japaneseVoice: "", rate: 1.25 } });
    handler({ data: { voice: 3, japaneseVoice: "", rate: 1 } });
    handler({ data: { voice: "", japaneseVoice: "", rate: "fast" } });
    handler({ data: { voice: "", rate: 1 } });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({ voice: "Kyoko", japaneseVoice: "", rate: 1.25 });
  });

  it("passes saved shortcuts and ignores malformed ones", () => {
    const callback = vi.fn();
    onShortcutsChanged(callback);
    const handler = runtime.handlers.get("settings:shortcuts-changed")!;

    handler({ data: { bindings: { "reader.nextPage": "Space", "library.addBook": "" } } });
    handler({ data: { bindings: null } });
    handler({ data: {} });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({ "reader.nextPage": "Space", "library.addBook": "" });
  });

  it("passes whether buttons show their keys and ignores malformed changes", () => {
    const callback = vi.fn();
    onShortcutHintsChanged(callback);
    const handler = runtime.handlers.get("settings:shortcut-hints-changed")!;

    handler({ data: { show: false } });
    handler({ data: { show: "no" } });
    handler({ data: null });
    expect(callback).toHaveBeenCalledOnce();
    expect(callback).toHaveBeenCalledWith(false);
  });

  it("calls back on reader and library settings changes whatever they carry", () => {
    const reader = vi.fn();
    const library = vi.fn();
    onReaderSettingsChanged(reader);
    onLibrarySettingsChanged(library);

    runtime.handlers.get("settings:reader-changed")!({ data: null });
    runtime.handlers.get("settings:library-changed")!({ data: { sortOrder: "title" } });
    expect(reader).toHaveBeenCalledOnce();
    expect(library).toHaveBeenCalledOnce();
  });
});
