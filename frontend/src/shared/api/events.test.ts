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
  onLanguageChanged,
  onLibrarySettingsChanged,
  onReadAloudChanged,
  onReaderSettingsChanged,
  onTintChanged,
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

  it("passes valid tint changes and ignores malformed ones", () => {
    const callback = vi.fn();
    onTintChanged(callback);
    const handler = runtime.handlers.get("settings:tint-changed")!;

    handler({ data: { enabled: true } });
    handler({ data: { enabled: "yes" } });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith(true);
  });

  it("passes valid read aloud changes and ignores malformed ones", () => {
    const callback = vi.fn();
    onReadAloudChanged(callback);
    const handler = runtime.handlers.get("settings:read-aloud-changed")!;

    handler({ data: { voice: "Kyoko", rate: 1.25 } });
    handler({ data: { voice: 3, rate: 1 } });
    handler({ data: { voice: "", rate: "fast" } });
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith({ voice: "Kyoko", rate: 1.25 });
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
