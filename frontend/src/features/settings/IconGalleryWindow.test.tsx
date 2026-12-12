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
  backend.saveIconSettings.mockImplementation(async (saved: string) => ({ icon: saved }));
  backend.getLanguageSettings.mockResolvedValue({ language: "en" });
});

function groups() {
  return within(screen.getByRole("navigation", { name: "Icon groups" }));
}

function icon(name: string) {
  return within(screen.getByRole("main")).getAllByRole("button", { name })[0]!;
}

function panel() {
  return within(screen.getByRole("complementary", { name: "Selected icon" }));
}

describe("IconGalleryWindow", () => {
  it("shows every icon by group and the one in use in the panel", async () => {
    render(<IconGalleryWindowApp />);

    expect(await screen.findByRole("heading", { name: "App Icons", level: 1 })).toBeTruthy();
    expect(screen.getByText("101 icons")).toBeTruthy();
    expect(screen.getAllByRole("region")).toHaveLength(13);
    await waitFor(() => expect(icon("Violet").getAttribute("aria-current")).toBe("true"));
    expect(icon("Violet").getAttribute("aria-pressed")).toBe("true");
    expect(icon("Neon · Ember").getAttribute("title")).toBe("Neon · Ember");
    expect(panel().getByRole("heading", { name: "Violet" })).toBeTruthy();
    expect(panel().getByText("Basic")).toBeTruthy();
    expect(panel().getByText("The ribbon in color on the theme's dark tile.")).toBeTruthy();
    expect(panel().getByRole("button", { name: "In Use" })).toHaveProperty("disabled", true);
    await waitFor(() => expect(document.documentElement.dataset.accent).toBe("violet"));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("previews a picked icon, switches its color and backdrop, then uses it", async () => {
    const { container } = render(<IconGalleryWindowApp />);
    await waitFor(() => expect(icon("Violet").getAttribute("aria-current")).toBe("true"));

    fireEvent.click(icon("Glass · Cobalt"));
    expect(panel().getByRole("heading", { name: "Glass · Cobalt" })).toBeTruthy();
    expect(panel().getByText("A frosted ribbon over soft, blurred color.")).toBeTruthy();
    const colors = within(panel().getByRole("group", { name: "Color" }));
    expect(colors.getByRole("button", { name: "Cobalt" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.click(colors.getByRole("button", { name: "Ember" }));
    expect(panel().getByRole("heading", { name: "Glass · Ember" })).toBeTruthy();
    expect(icon("Glass · Ember").getAttribute("aria-pressed")).toBe("true");

    expect(container.querySelector(".icon-gallery-preview.is-light")).not.toBeNull();
    fireEvent.click(panel().getByRole("button", { name: "Dark" }));
    expect(container.querySelector(".icon-gallery-preview.is-dark")).not.toBeNull();

    fireEvent.click(icon("Gold foil"));
    expect(panel().getByText("Gilt stamped into oxblood leather, like an old spine.")).toBeTruthy();
    expect(panel().queryByRole("group", { name: "Color" })).toBeNull();
    expect(backend.saveIconSettings).not.toHaveBeenCalled();
    fireEvent.click(panel().getByRole("button", { name: "Use This Icon" }));

    await waitFor(() => expect(backend.saveIconSettings).toHaveBeenCalledWith("gold-foil"));
    await waitFor(() =>
      expect(panel().getByRole("button", { name: "In Use" })).toHaveProperty("disabled", true),
    );
    expect(icon("Gold foil").getAttribute("aria-current")).toBe("true");
    expect(icon("Violet").getAttribute("aria-current")).toBeNull();
  });

  it("explains a failed save and keeps the icon in use", async () => {
    backend.saveIconSettings.mockRejectedValue(new Error("icon unavailable"));
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(icon("Violet").getAttribute("aria-current")).toBe("true"));

    fireEvent.click(icon("Neon · Ember"));
    fireEvent.click(panel().getByRole("button", { name: "Use This Icon" }));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "icon unavailable");
    expect(icon("Violet").getAttribute("aria-current")).toBe("true");
    expect(panel().getByRole("button", { name: "Use This Icon" })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("filters by group and by name", async () => {
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(icon("Violet").getAttribute("aria-current")).toBe("true"));

    fireEvent.click(groups().getByRole("button", { name: /Through the year/ }));
    expect(
      groups()
        .getByRole("button", { name: /Through the year/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(icon("Hanabi")).toBeTruthy();

    fireEvent.click(groups().getByRole("button", { name: /All/ }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search icons" }), {
      target: { value: "  GLASS " },
    });
    expect(
      screen.getAllByRole("region").map((region) => region.getAttribute("aria-label")),
    ).toEqual(["Glass", "Seasons and nature", "Atmosphere"]);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search icons" }), {
      target: { value: "nothing like this" },
    });
    expect(screen.getByText("No icons match.")).toBeTruthy();
    expect(screen.queryAllByRole("region")).toHaveLength(0);
  });

  it("follows the icon, mode, and theme saved in other windows", async () => {
    render(<IconGalleryWindowApp />);
    await waitFor(() => expect(icon("Violet").getAttribute("aria-current")).toBe("true"));

    act(() => {
      events.icon.forEach((callback) => callback("sumi"));
      events.appearance.forEach((callback) => callback("light"));
      events.accent.forEach((callback) => callback("ember"));
    });

    expect(icon("Sumi").getAttribute("aria-current")).toBe("true");
    expect(panel().getByRole("heading", { name: "Sumi" })).toBeTruthy();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.accent).toBe("ember");
  });
});
