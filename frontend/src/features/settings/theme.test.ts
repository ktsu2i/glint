import { describe, expect, it, vi } from "vite-plus/test";
import { syncDocumentAccent, syncDocumentTint, syncDocumentTheme } from "./theme";

function mediaQuery(matches: boolean) {
  return {
    matches,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;
}

describe("syncDocumentTheme", () => {
  it.each(["light", "dark"] as const)("applies an explicit %s theme", (preference) => {
    const root = document.createElement("html");
    const query = mediaQuery(preference === "light");

    const cleanup = syncDocumentTheme(preference, root, query);

    expect(root.dataset.theme).toBe(preference);
    expect(root.dataset.themePreference).toBe(preference);
    expect(root.style.colorScheme).toBe(preference);
    expect(query.addEventListener).not.toHaveBeenCalled();
    cleanup();
  });

  it("follows system changes and removes its listener", () => {
    const root = document.createElement("html");
    const query = mediaQuery(true);

    const cleanup = syncDocumentTheme("system", root, query);

    expect(root.dataset.theme).toBe("dark");
    const listener = vi.mocked(query.addEventListener).mock.calls[0]![1] as EventListener;
    Object.defineProperty(query, "matches", { value: false });
    listener(new Event("change"));
    expect(root.dataset.theme).toBe("light");

    cleanup();
    expect(query.removeEventListener).toHaveBeenCalledWith("change", listener);
  });
});

describe("syncDocumentAccent", () => {
  it("marks the root with the accent", () => {
    const root = document.createElement("html");

    syncDocumentAccent("cobalt", root);

    expect(root.dataset.accent).toBe("cobalt");
  });

  it("marks the document root by default", () => {
    syncDocumentAccent("coral");

    expect(document.documentElement.dataset.accent).toBe("coral");
  });
});

describe("syncDocumentTint", () => {
  it("marks whether the accent tints the background", () => {
    const root = document.createElement("html");

    syncDocumentTint(true, root);
    expect(root.dataset.tint).toBe("on");
    syncDocumentTint(false, root);
    expect(root.dataset.tint).toBe("off");
  });

  it("marks the document root by default", () => {
    syncDocumentTint(true);

    expect(document.documentElement.dataset.tint).toBe("on");
  });
});
