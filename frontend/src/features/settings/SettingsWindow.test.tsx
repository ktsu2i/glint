import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  getPageLayoutDefaults: vi.fn(),
  saveDefaultPageLayout: vi.fn(),
}));
const settingsEvents = vi.hoisted(() => ({
  appearance: [] as Array<(theme: string) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("../../shared/api/events", () => ({
  onAppearanceChanged: (callback: (theme: string) => void) => {
    settingsEvents.appearance.push(callback);
    return () => {};
  },
  onLanguageChanged: () => () => {},
}));

import { SettingsWindowApp } from "./SettingsWindow";

beforeEach(() => {
  vi.clearAllMocks();
  settingsEvents.appearance = [];
  delete document.documentElement.dataset.theme;
  backend.getAppearanceSettings.mockResolvedValue({ theme: "dark" });
  backend.saveAppearanceSettings.mockImplementation(async (theme: string) => ({ theme }));
  backend.getLanguageSettings.mockResolvedValue({ language: "ja" });
  backend.saveLanguageSettings.mockImplementation(async (language: string) => ({ language }));
  backend.getPageLayoutDefaults.mockResolvedValue({ pdf: "single", epub: "spread" });
  backend.saveDefaultPageLayout.mockImplementation(async (format: string, layout: string) => ({
    pdf: "single",
    epub: "spread",
    [format]: layout,
  }));
});

describe("SettingsWindow", () => {
  it("restores, applies, and saves the theme", async () => {
    render(<SettingsWindowApp />);

    const dark = await screen.findByRole("button", { name: /ダーク/ });
    await waitFor(() => expect(dark.getAttribute("aria-pressed")).toBe("true"));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("heading", { name: "表示", level: 1 })).toBeTruthy();
    expect(screen.queryByText(/API key/i)).toBeNull();

    const light = screen.getByRole("button", { name: /ライト/ });
    await waitFor(() => expect(light).toHaveProperty("disabled", false));
    fireEvent.click(light);
    await waitFor(() => expect(backend.saveAppearanceSettings).toHaveBeenCalledWith("light"));
    await waitFor(() => expect(light.getAttribute("aria-pressed")).toBe("true"));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("rolls back the theme when saving fails", async () => {
    backend.saveAppearanceSettings.mockRejectedValue(new Error("settings unavailable"));
    render(<SettingsWindowApp />);

    const light = await screen.findByRole("button", { name: /ライト/ });
    await waitFor(() => expect(light).toHaveProperty("disabled", false));
    fireEvent.click(light);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "settings unavailable");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("button", { name: /ダーク/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("follows a theme saved elsewhere", async () => {
    render(<SettingsWindowApp />);
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));

    act(() => settingsEvents.appearance.forEach((callback) => callback("system")));
    expect(screen.getByRole("button", { name: /システム/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("switches to the language tab and saves the interface language", async () => {
    render(<SettingsWindowApp />);
    await screen.findByRole("button", { name: /ダーク/ });

    fireEvent.click(screen.getByRole("tab", { name: "言語" }));
    expect(screen.getByRole("tab", { name: "言語" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("heading", { name: "言語", level: 1 })).toBeTruthy();
    const english = screen.getByRole("button", { name: /English/ });
    await waitFor(() => expect(english).toHaveProperty("disabled", false));
    fireEvent.click(english);

    await waitFor(() => expect(backend.saveLanguageSettings).toHaveBeenCalledWith("en"));
    expect(await screen.findByRole("heading", { name: "Language", level: 1 })).toBeTruthy();
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
  });

  it("keeps the previous language when saving fails", async () => {
    backend.saveLanguageSettings.mockRejectedValue(new Error("language storage unavailable"));
    render(<SettingsWindowApp />);
    await screen.findByRole("button", { name: /ダーク/ });

    fireEvent.click(screen.getByRole("tab", { name: "言語" }));
    const english = screen.getByRole("button", { name: /English/ });
    await waitFor(() => expect(english).toHaveProperty("disabled", false));
    fireEvent.click(english);

    expect(await screen.findByText("language storage unavailable")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "言語", level: 1 })).toBeTruthy();
    await waitFor(() => expect(document.documentElement.lang).toBe("ja"));
  });

  it("switches to the reading tab and saves the default layout of each format", async () => {
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    expect(screen.getByRole("heading", { name: "読書", level: 1 })).toBeTruthy();
    const pdf = screen.getByRole("group", { name: "PDF" });
    const epub = screen.getByRole("group", { name: "EPUB" });
    await waitFor(() =>
      expect(
        within(pdf)
          .getByRole("button", { name: /片開き/ })
          .getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(
      within(epub)
        .getByRole("button", { name: /両開き/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    const pdfSpread = within(pdf).getByRole("button", { name: /両開き/ });
    await waitFor(() => expect(pdfSpread).toHaveProperty("disabled", false));
    fireEvent.click(pdfSpread);
    await waitFor(() =>
      expect(backend.saveDefaultPageLayout).toHaveBeenCalledWith("pdf", "spread"),
    );
    await waitFor(() => expect(pdfSpread.getAttribute("aria-pressed")).toBe("true"));

    const epubSingle = within(epub).getByRole("button", { name: /片開き/ });
    await waitFor(() => expect(epubSingle).toHaveProperty("disabled", false));
    fireEvent.click(epubSingle);
    await waitFor(() =>
      expect(backend.saveDefaultPageLayout).toHaveBeenLastCalledWith("epub", "single"),
    );
    await waitFor(() => expect(epubSingle.getAttribute("aria-pressed")).toBe("true"));
  });

  it("keeps the previous default layout when saving fails", async () => {
    backend.saveDefaultPageLayout.mockRejectedValue(new Error("settings unavailable"));
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    const pdf = screen.getByRole("group", { name: "PDF" });
    const spread = within(pdf).getByRole("button", { name: /両開き/ });
    await waitFor(() => expect(spread).toHaveProperty("disabled", false));
    fireEvent.click(spread);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "settings unavailable");
    expect(
      within(pdf)
        .getByRole("button", { name: /片開き/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
