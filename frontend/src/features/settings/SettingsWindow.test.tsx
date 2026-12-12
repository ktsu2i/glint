import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getAccentSettings: vi.fn(),
  saveAccentSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  getPageLayoutSettings: vi.fn(),
  savePageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
  saveReaderBarsSettings: vi.fn(),
}));
const settingsEvents = vi.hoisted(() => ({
  appearance: [] as Array<(theme: string) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("./api", () => ({
  getMcpSettings: async () => ({ enabled: true }),
  saveMcpSettings: async (enabled: boolean) => ({ enabled }),
  getMcpCommand: async () => ({
    path: "/Applications/Glint.app/Contents/MacOS/Glint",
    args: ["mcp"],
  }),
  copyText: async () => {},
}));
vi.mock("../../shared/api/events", () => ({
  onAccentChanged: () => () => {},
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
  backend.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
  backend.saveAccentSettings.mockImplementation(async (accent: string) => ({ accent }));
  backend.saveAppearanceSettings.mockImplementation(async (theme: string) => ({ theme }));
  backend.getLanguageSettings.mockResolvedValue({ language: "ja" });
  backend.saveLanguageSettings.mockImplementation(async (language: string) => ({ language }));
  backend.getPageLayoutSettings.mockResolvedValue({ defaultLayout: "single" });
  backend.savePageLayoutSettings.mockImplementation(async (defaultLayout: string) => ({
    defaultLayout,
  }));
  backend.getReaderBarsSettings.mockResolvedValue({ showOnOpen: true });
  backend.saveReaderBarsSettings.mockImplementation(async (showOnOpen: boolean) => ({
    showOnOpen,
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

  it("shows the six accent colors and saves the chosen one", async () => {
    render(<SettingsWindowApp />);

    const evergreen = await screen.findByRole("button", { name: "エバーグリーン" });
    await waitFor(() => expect(evergreen.getAttribute("aria-pressed")).toBe("true"));
    expect(
      screen
        .getByRole("group", { name: "アクセントカラー" })
        .querySelectorAll(".settings-accent-option"),
    ).toHaveLength(6);

    const ember = screen.getByRole("button", { name: "エンバー" });
    await waitFor(() => expect(ember).toHaveProperty("disabled", false));
    fireEvent.click(ember);

    await waitFor(() => expect(backend.saveAccentSettings).toHaveBeenCalledWith("ember"));
    await waitFor(() => expect(ember.getAttribute("aria-pressed")).toBe("true"));
    expect(document.documentElement.dataset.accent).toBe("ember");
  });

  it("explains a failed accent save", async () => {
    backend.saveAccentSettings.mockRejectedValue(new Error("accent unavailable"));
    render(<SettingsWindowApp />);

    const coral = await screen.findByRole("button", { name: "コーラル" });
    await waitFor(() => expect(coral).toHaveProperty("disabled", false));
    fireEvent.click(coral);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "accent unavailable");
    expect(
      screen.getByRole("button", { name: "エバーグリーン" }).getAttribute("aria-pressed"),
    ).toBe("true");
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

  it("switches to the reading tab and saves the default page layout", async () => {
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    expect(screen.getByRole("heading", { name: "読書", level: 1 })).toBeTruthy();
    const single = screen.getByRole("button", { name: /片開き/ });
    await waitFor(() => expect(single.getAttribute("aria-pressed")).toBe("true"));

    const spread = screen.getByRole("button", { name: /両開き/ });
    await waitFor(() => expect(spread).toHaveProperty("disabled", false));
    fireEvent.click(spread);
    await waitFor(() => expect(backend.savePageLayoutSettings).toHaveBeenCalledWith("spread"));
    await waitFor(() => expect(spread.getAttribute("aria-pressed")).toBe("true"));
  });

  it("saves whether the toolbars show when a book opens", async () => {
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    const show = screen.getByRole("button", { name: /^表示する/ });
    await waitFor(() => expect(show.getAttribute("aria-pressed")).toBe("true"));

    const hide = screen.getByRole("button", { name: /^表示しない/ });
    await waitFor(() => expect(hide).toHaveProperty("disabled", false));
    fireEvent.click(hide);
    await waitFor(() => expect(backend.saveReaderBarsSettings).toHaveBeenCalledWith(false));
    await waitFor(() => expect(hide.getAttribute("aria-pressed")).toBe("true"));
    expect(show.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the previous toolbar choice when saving fails", async () => {
    backend.saveReaderBarsSettings.mockRejectedValue(new Error("settings unavailable"));
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    const hide = screen.getByRole("button", { name: /^表示しない/ });
    await waitFor(() => expect(hide).toHaveProperty("disabled", false));
    fireEvent.click(hide);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "settings unavailable");
    expect(hide.getAttribute("aria-pressed")).toBe("false");
  });

  it("explains a failed toolbar setting load", async () => {
    backend.getReaderBarsSettings.mockRejectedValue("");
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "読書設定を読み込めませんでした。",
    );
  });

  it("keeps the previous default page layout when saving fails", async () => {
    backend.savePageLayoutSettings.mockRejectedValue(new Error("settings unavailable"));
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    const spread = screen.getByRole("button", { name: /両開き/ });
    await waitFor(() => expect(spread).toHaveProperty("disabled", false));
    fireEvent.click(spread);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "settings unavailable");
    expect(screen.getByRole("button", { name: /片開き/ }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("does not save the options that are already chosen", async () => {
    render(<SettingsWindowApp />);
    const dark = await screen.findByRole("button", { name: /ダーク/ });
    await waitFor(() => expect(dark).toHaveProperty("disabled", false));
    fireEvent.click(dark);

    fireEvent.click(screen.getByRole("tab", { name: "言語" }));
    const japanese = screen.getByRole("button", { name: /日本語/ });
    await waitFor(() => expect(japanese).toHaveProperty("disabled", false));
    fireEvent.click(japanese);

    fireEvent.click(screen.getByRole("tab", { name: "読書" }));
    const single = screen.getByRole("button", { name: /片開き/ });
    await waitFor(() => expect(single).toHaveProperty("disabled", false));
    fireEvent.click(single);
    const show = screen.getByRole("button", { name: /^表示する/ });
    await waitFor(() => expect(show).toHaveProperty("disabled", false));
    fireEvent.click(show);

    expect(backend.saveAppearanceSettings).not.toHaveBeenCalled();
    expect(backend.saveLanguageSettings).not.toHaveBeenCalled();
    expect(backend.savePageLayoutSettings).not.toHaveBeenCalled();
    expect(backend.saveReaderBarsSettings).not.toHaveBeenCalled();
  });

  it.each([
    ["a message", "appearance broken", "appearance broken"],
    ["a blank message", "  ", "表示設定を読み込めませんでした。"],
    ["something else", 42, "表示設定を読み込めませんでした。"],
  ])("explains a failed appearance load given %s", async (_, reason, message) => {
    backend.getAppearanceSettings.mockRejectedValue(reason);
    render(<SettingsWindowApp />);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", message);
  });

  it("explains a failed reading settings load", async () => {
    backend.getPageLayoutSettings.mockRejectedValue(new Error("layout broken"));
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "読書" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "layout broken");
  });

  it.each([
    ["loaded", (answer: { resolve: (value: never) => void }) => answer.resolve({} as never)],
    ["failed", (answer: { reject: (reason: unknown) => void }) => answer.reject(new Error("late"))],
  ])("ignores settings %s after the window closed", async (_, settle) => {
    const answers: Array<{ resolve: (value: never) => void; reject: (reason: unknown) => void }> =
      [];
    const later = () =>
      new Promise<never>((resolve, reject) => {
        answers.push({ resolve, reject });
      });
    backend.getAppearanceSettings.mockImplementation(later);
    backend.getPageLayoutSettings.mockImplementation(later);
    backend.getReaderBarsSettings.mockImplementation(later);
    const { unmount } = render(<SettingsWindowApp />);
    await waitFor(() => expect(answers).toHaveLength(3));
    const theme = document.documentElement.dataset.theme;
    unmount();

    await act(async () => answers.forEach((answer) => settle(answer)));

    expect(document.documentElement.dataset.theme).toBe(theme);
  });
  it("switches to the MCP tab", async () => {
    render(<SettingsWindowApp />);

    fireEvent.click(await screen.findByRole("tab", { name: "MCP" }));

    expect(screen.getByRole("tab", { name: "MCP" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("heading", { name: "MCP", level: 1 })).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "AIエージェントからのアクセス" }),
    ).toBeTruthy();
    expect((await screen.findByLabelText("Codex", { selector: "pre" })).textContent).toContain(
      "[mcp_servers.glint]",
    );
  });
});
