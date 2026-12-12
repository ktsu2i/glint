import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getAccentSettings: vi.fn(),
  saveAccentSettings: vi.fn(),
  getIconSettings: vi.fn(),
  saveIconSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
}));
const events = vi.hoisted(() => ({
  appearance: [] as Array<(theme: string) => void>,
  accent: [] as Array<(accent: string) => void>,
  icon: [] as Array<(icon: string) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("../../shared/api/events", () => ({
  onAppearanceChanged: (callback: (theme: string) => void) => {
    events.appearance.push(callback);
    return () => {};
  },
  onAccentChanged: (callback: (accent: string) => void) => {
    events.accent.push(callback);
    return () => {};
  },
  onIconChanged: (callback: (icon: string) => void) => {
    events.icon.push(callback);
    return () => {};
  },
  onLanguageChanged: () => () => {},
}));

import { IconGalleryWindowApp } from "./IconGalleryWindow";

beforeEach(() => {
  vi.clearAllMocks();
  events.appearance = [];
  events.accent = [];
  events.icon = [];
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.accent;
  backend.getAppearanceSettings.mockResolvedValue({ theme: "dark" });
  backend.getAccentSettings.mockResolvedValue({ accent: "violet" });
  backend.getIconSettings.mockResolvedValue({ icon: "violet" });
  backend.saveIconSettings.mockImplementation(async (icon: string) => ({ icon }));
  backend.getLanguageSettings.mockResolvedValue({ language: "en" });
});

function detail() {
  return within(screen.getByRole("complementary", { name: "Selected icon" }));
}

function groups() {
  return within(screen.getByRole("navigation", { name: "Icon groups" }));
}

describe("IconGalleryWindow", () => {
  it("shows every icon by group, starting on the one in use", async () => {
    render(<IconGalleryWindowApp />);

    expect(await screen.findByRole("heading", { name: "App Icons", level: 1 })).toBeTruthy();
    expect(screen.getByText("101 icons")).toBeTruthy();
    expect(screen.getAllByRole("region")).toHaveLength(10);
    await waitFor(() => expect(detail().getByRole("heading", { name: "Violet" })).toBeTruthy());
    expect(detail().getByText("Basic")).toBeTruthy();
    expect(detail().getByRole("button", { name: "In Use" })).toHaveProperty("disabled", true);
    expect(
      within(screen.getByRole("region", { name: "Basic" }))
        .getByRole("button", { name: "Violet" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    await waitFor(() => expect(document.documentElement.dataset.accent).toBe("violet"));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("previews a picked icon and uses it", async () => {
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(detail().getByRole("heading", { name: "Violet" })).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Gold foil" }));
    expect(detail().getByRole("heading", { name: "Gold foil" })).toBeTruthy();
    expect(detail().getByText("Specials")).toBeTruthy();
    fireEvent.click(detail().getByRole("button", { name: "Use This Icon" }));

    await waitFor(() => expect(backend.saveIconSettings).toHaveBeenCalledWith("gold-foil"));
    await waitFor(() =>
      expect(detail().getByRole("button", { name: "In Use" })).toHaveProperty("disabled", true),
    );
  });

  it("explains a failed save and keeps the icon in use", async () => {
    backend.saveIconSettings.mockRejectedValue(new Error("icon unavailable"));
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(detail().getByRole("heading", { name: "Violet" })).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Neon · Ember" }));
    fireEvent.click(detail().getByRole("button", { name: "Use This Icon" }));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "icon unavailable");
    expect(detail().getByRole("button", { name: "Use This Icon" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("filters by group and by name", async () => {
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(detail().getByRole("heading", { name: "Violet" })).toBeTruthy());

    fireEvent.click(groups().getByRole("button", { name: /Through the year/ }));
    expect(
      groups()
        .getByRole("button", { name: /Through the year/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Hanabi" })).toBeTruthy();

    fireEvent.click(groups().getByRole("button", { name: /All/ }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search icons" }), {
      target: { value: "  GLASS " },
    });
    expect(
      screen.getAllByRole("region").map((region) => region.getAttribute("aria-label")),
    ).toEqual(["Finishes", "Seasons and nature", "Atmosphere"]);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search icons" }), {
      target: { value: "nothing like this" },
    });
    expect(screen.getByText("No icons match.")).toBeTruthy();
    expect(screen.queryAllByRole("region")).toHaveLength(0);
  });

  it("follows the icon, mode, and theme saved in other windows", async () => {
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(detail().getByRole("heading", { name: "Violet" })).toBeTruthy());

    act(() => {
      events.icon.forEach((callback) => callback("sumi"));
      events.appearance.forEach((callback) => callback("light"));
      events.accent.forEach((callback) => callback("ember"));
    });

    expect(detail().getByRole("heading", { name: "Sumi" })).toBeTruthy();
    expect(detail().getByRole("button", { name: "In Use" })).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.accent).toBe("ember");
  });
});
