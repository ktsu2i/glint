import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const api = vi.hoisted(() => ({ openLink: vi.fn() }));

vi.mock("../api", () => api);

import { isOpenableLink, openBookLink } from "./links";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("book links", () => {
  it("accepts only web and email links", () => {
    expect(isOpenableLink("https://example.com")).toBe(true);
    expect(isOpenableLink("HTTP://example.com")).toBe(true);
    expect(isOpenableLink("mailto:reader@example.com")).toBe(true);
    expect(isOpenableLink("javascript:alert(1)")).toBe(false);
    expect(isOpenableLink("file:///etc/passwd")).toBe(false);
    expect(isOpenableLink("tel:+81000000000")).toBe(false);
    expect(isOpenableLink("chapter2.xhtml")).toBe(false);
  });

  it("opens a link through the backend", () => {
    api.openLink.mockResolvedValue(undefined);

    openBookLink("https://example.com");

    expect(api.openLink).toHaveBeenCalledWith("https://example.com");
  });

  it("logs a link that fails to open", async () => {
    const failure = new Error("no browser");
    api.openLink.mockRejectedValue(failure);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    openBookLink("https://example.com");

    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith("Opening the link failed", failure));
    warn.mockRestore();
  });
});
