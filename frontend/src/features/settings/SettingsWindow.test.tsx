import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubSpeech } from "../../test/speech";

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
  getTintSettings: vi.fn(),
  saveTintSettings: vi.fn(),
  getReadAloudSettings: vi.fn(),
  saveReadAloudSettings: vi.fn(),
  readAloudRates: [0.8, 1, 1.25, 1.5],
}));
const feature = vi.hoisted(() => ({
  getAppInfo: vi.fn(),
  saveAutomaticUpdateChecks: vi.fn(),
  checkForUpdates: vi.fn(),
  showDataDirectory: vi.fn(),
  getLibrarySortOrder: vi.fn(),
  saveLibrarySortOrder: vi.fn(),
  getEpubTextSettings: vi.fn(),
  saveEpubTextSettings: vi.fn(),
  getMcpSettings: async () => ({ enabled: true }),
  saveMcpSettings: async (enabled: boolean) => ({ enabled }),
  getMcpCommand: async () => ({
    path: "/Applications/Glint.app/Contents/MacOS/Glint",
    args: ["mcp"],
  }),
  copyText: async () => {},
}));
const settingsEvents = vi.hoisted(() => ({
  appearance: [] as Array<(theme: string) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("./api", () => feature);
vi.mock("../../shared/api/events", () => ({
  onAccentChanged: () => () => {},
  onAppearanceChanged: (callback: (theme: string) => void) => {
    settingsEvents.appearance.push(callback);
    return () => {};
  },
  onLanguageChanged: () => () => {},
}));

import { SettingsWindowApp } from "./SettingsWindow";

const epubText = {
  epubFontScale: 100,
  epubFont: "original",
  epubLineHeight: "normal",
  epubMargin: "normal",
};

beforeEach(() => {
  vi.clearAllMocks();
  Reflect.deleteProperty(window, "speechSynthesis");
  settingsEvents.appearance = [];
  delete document.documentElement.dataset.theme;
  backend.getAppearanceSettings.mockResolvedValue({ theme: "dark" });
  backend.saveAppearanceSettings.mockImplementation(async (theme: string) => ({ theme }));
  backend.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
  backend.saveAccentSettings.mockImplementation(async (accent: string) => ({ accent }));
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
  backend.getTintSettings.mockResolvedValue({ enabled: false });
  backend.saveTintSettings.mockImplementation(async (enabled: boolean) => ({ enabled }));
  backend.getReadAloudSettings.mockResolvedValue({ voice: "", rate: 1 });
  backend.saveReadAloudSettings.mockImplementation(async (settings: unknown) => settings);
  feature.getAppInfo.mockResolvedValue({
    version: "0.10.0",
    dataDirectory: "~/Library/Application Support/Glint",
    updatesAvailable: true,
    automaticUpdateChecks: true,
  });
  feature.saveAutomaticUpdateChecks.mockImplementation(async (enabled: boolean) => enabled);
  feature.checkForUpdates.mockResolvedValue(undefined);
  feature.showDataDirectory.mockResolvedValue(undefined);
  feature.getLibrarySortOrder.mockResolvedValue("recent");
  feature.saveLibrarySortOrder.mockImplementation(async (order: string) => order);
  feature.getEpubTextSettings.mockResolvedValue(epubText);
  feature.saveEpubTextSettings.mockImplementation(async (settings: unknown) => settings);
});

async function whenEnabled<T extends HTMLElement>(element: Promise<T> | T): Promise<T> {
  const found = await element;
  await waitFor(() => expect(found).toHaveProperty("disabled", false));
  return found;
}

async function openTab(name: string) {
  fireEvent.click(await screen.findByRole("tab", { name }));
}

describe("SettingsWindow", () => {
  it("opens on the general settings and moves between tabs", async () => {
    render(<SettingsWindowApp />);

    expect(await screen.findByRole("heading", { name: "一般", level: 1 })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "一般" }).getAttribute("aria-selected")).toBe("true");
    await openTab("表示");
    expect(screen.getByRole("heading", { name: "表示", level: 1 })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "テーマ", level: 2 })).toBeTruthy();
    await openTab("読書");
    expect(screen.getByRole("heading", { name: "読書", level: 1 })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "本を開いたとき", level: 2 })).toBeTruthy();
    await openTab("連携");
    expect(screen.getByRole("heading", { name: "連携", level: 1 })).toBeTruthy();
    expect(
      await screen.findByRole("heading", { name: "AIエージェント（MCP）", level: 2 }),
    ).toBeTruthy();
    expect((await screen.findByLabelText("Codex", { selector: "pre" })).textContent).toContain(
      "[mcp_servers.glint]",
    );
  });

  it("saves the interface language", async () => {
    render(<SettingsWindowApp />);

    const language = await whenEnabled(screen.findByRole("combobox", { name: "表示言語" }));
    await waitFor(() => expect(language).toHaveProperty("value", "ja"));
    fireEvent.change(language, { target: { value: "en" } });

    await waitFor(() => expect(backend.saveLanguageSettings).toHaveBeenCalledWith("en"));
    expect(await screen.findByRole("heading", { name: "General", level: 1 })).toBeTruthy();
  });

  it("keeps the previous language when saving fails", async () => {
    backend.saveLanguageSettings.mockRejectedValue(new Error("language storage unavailable"));
    render(<SettingsWindowApp />);

    const language = await whenEnabled(screen.findByRole("combobox", { name: "表示言語" }));
    fireEvent.change(language, { target: { value: "en" } });

    expect(await screen.findByText("language storage unavailable")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "一般", level: 1 })).toBeTruthy();
  });

  it("saves the library sort order and rolls it back when saving fails", async () => {
    feature.getLibrarySortOrder.mockResolvedValue("title");
    render(<SettingsWindowApp />);

    const sort = await whenEnabled(screen.findByRole("combobox", { name: "本の並び順" }));
    await waitFor(() => expect(sort).toHaveProperty("value", "title"));
    fireEvent.change(sort, { target: { value: "progress" } });
    await waitFor(() => expect(feature.saveLibrarySortOrder).toHaveBeenCalledWith("progress"));
    await waitFor(() => expect(sort).toHaveProperty("value", "progress"));

    feature.saveLibrarySortOrder.mockRejectedValue(new Error("sort unavailable"));
    await whenEnabled(sort);
    fireEvent.change(sort, { target: { value: "added" } });
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "sort unavailable");
    expect(sort).toHaveProperty("value", "progress");
  });

  it("ignores a choice that is not one of the options", async () => {
    render(<SettingsWindowApp />);

    const sort = await whenEnabled(screen.findByRole("combobox", { name: "本の並び順" }));
    fireEvent.change(sort, { target: { value: "shelf" } });

    expect(feature.saveLibrarySortOrder).not.toHaveBeenCalled();
  });

  it("shows where the library lives and opens it in Finder", async () => {
    render(<SettingsWindowApp />);

    expect(await screen.findByText("~/Library/Application Support/Glint")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Finderで表示" }));
    await waitFor(() => expect(feature.showDataDirectory).toHaveBeenCalledOnce());

    feature.showDataDirectory.mockRejectedValue("");
    fireEvent.click(screen.getByRole("button", { name: "Finderで表示" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "データのフォルダを開けませんでした。",
    );
  });

  it("turns automatic update checks off and checks now", async () => {
    render(<SettingsWindowApp />);

    const automatic = await screen.findByRole("switch", { name: "アップデートを自動で確認" });
    expect(automatic.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Glint 0.10.0")).toBeTruthy();
    fireEvent.click(automatic);
    await waitFor(() => expect(feature.saveAutomaticUpdateChecks).toHaveBeenCalledWith(false));
    await waitFor(() => expect(automatic.getAttribute("aria-checked")).toBe("false"));

    fireEvent.click(screen.getByRole("button", { name: "今すぐ確認" }));
    await waitFor(() => expect(feature.checkForUpdates).toHaveBeenCalledOnce());
  });

  it("explains update failures and keeps the previous choice", async () => {
    feature.saveAutomaticUpdateChecks.mockRejectedValue(new Error("updater busy"));
    feature.checkForUpdates.mockRejectedValue(new Error("offline"));
    render(<SettingsWindowApp />);

    const automatic = await screen.findByRole("switch", { name: "アップデートを自動で確認" });
    fireEvent.click(automatic);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "updater busy");
    expect(automatic.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "今すぐ確認" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveProperty("textContent", "offline"));
  });

  it("says when the build cannot update itself", async () => {
    feature.getAppInfo.mockResolvedValue({
      version: "dev",
      dataDirectory: "/tmp/Glint",
      updatesAvailable: false,
      automaticUpdateChecks: false,
    });
    render(<SettingsWindowApp />);

    expect(await screen.findByText("このビルドは自動でアップデートできません。")).toBeTruthy();
    expect(screen.getByText("Glint dev")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "アップデートを自動で確認" })).toBeNull();
    expect(screen.queryByRole("button", { name: "今すぐ確認" })).toBeNull();
  });

  it("explains app information that cannot be loaded", async () => {
    feature.getAppInfo.mockRejectedValue(new Error("no info"));
    render(<SettingsWindowApp />);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "no info");
    expect(screen.queryByRole("heading", { name: "アップデート" })).toBeNull();
  });

  it("restores, applies, and saves the theme, and follows changes from elsewhere", async () => {
    render(<SettingsWindowApp />);
    await openTab("表示");

    const dark = await screen.findByRole("button", { name: "ダーク" });
    await waitFor(() => expect(dark.getAttribute("aria-pressed")).toBe("true"));
    expect(document.documentElement.dataset.theme).toBe("dark");

    const light = await whenEnabled(screen.getByRole("button", { name: "ライト" }));
    fireEvent.click(light);
    await waitFor(() => expect(backend.saveAppearanceSettings).toHaveBeenCalledWith("light"));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("light"));

    act(() => settingsEvents.appearance.forEach((callback) => callback("system")));
    expect(screen.getByRole("button", { name: "システム" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("rolls back the theme when saving fails, and skips the theme already chosen", async () => {
    backend.saveAppearanceSettings.mockRejectedValue(new Error("settings unavailable"));
    render(<SettingsWindowApp />);
    await openTab("表示");

    const dark = await whenEnabled(screen.findByRole("button", { name: "ダーク" }));
    await waitFor(() => expect(dark.getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(dark);
    expect(backend.saveAppearanceSettings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "ライト" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "settings unavailable");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it.each([
    ["an error", new Error("appearance broken"), "appearance broken"],
    ["something else", "appearance broken", "表示設定を読み込めませんでした。"],
  ])("explains a failed appearance load given %s", async (_, reason, message) => {
    backend.getAppearanceSettings.mockRejectedValue(reason);
    render(<SettingsWindowApp />);
    await openTab("表示");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", message);
  });

  it("shows the six accent colors and saves the chosen one", async () => {
    render(<SettingsWindowApp />);
    await openTab("表示");

    const group = await screen.findByRole("group", { name: "アクセントカラー" });
    expect(group.querySelectorAll("button")).toHaveLength(6);
    const ember = await whenEnabled(screen.getByRole("button", { name: "エンバー" }));
    fireEvent.click(ember);

    await waitFor(() => expect(backend.saveAccentSettings).toHaveBeenCalledWith("ember"));
    await waitFor(() => expect(ember.getAttribute("aria-pressed")).toBe("true"));
    expect(document.documentElement.dataset.accent).toBe("ember");
  });

  it("explains a failed accent save", async () => {
    backend.saveAccentSettings.mockRejectedValue(new Error("accent unavailable"));
    render(<SettingsWindowApp />);
    await openTab("表示");

    fireEvent.click(await whenEnabled(screen.findByRole("button", { name: "コーラル" })));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "accent unavailable");
    expect(
      screen.getByRole("button", { name: "エバーグリーン" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("saves the background tint and rolls it back when saving fails", async () => {
    render(<SettingsWindowApp />);
    await openTab("表示");

    const tint = await whenEnabled(
      screen.findByRole("switch", { name: "背景にもアクセントカラーを付ける" }),
    );
    expect(tint.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(tint);
    await waitFor(() => expect(backend.saveTintSettings).toHaveBeenCalledWith(true));
    await waitFor(() => expect(tint.getAttribute("aria-checked")).toBe("true"));

    backend.saveTintSettings.mockRejectedValue(new Error("tint unavailable"));
    fireEvent.click(await whenEnabled(tint));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "tint unavailable");
    expect(tint.getAttribute("aria-checked")).toBe("true");
  });

  it("saves the default page layout and the toolbars", async () => {
    render(<SettingsWindowApp />);
    await openTab("読書");

    const single = await screen.findByRole("button", { name: "片開き" });
    await waitFor(() => expect(single.getAttribute("aria-pressed")).toBe("true"));
    fireEvent.click(await whenEnabled(screen.getByRole("button", { name: "両開き" })));
    await waitFor(() => expect(backend.savePageLayoutSettings).toHaveBeenCalledWith("spread"));

    const bars = await whenEnabled(screen.getByRole("switch", { name: "ツールバーを表示" }));
    expect(bars.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(bars);
    await waitFor(() => expect(backend.saveReaderBarsSettings).toHaveBeenCalledWith(false));
    await waitFor(() => expect(bars.getAttribute("aria-checked")).toBe("false"));
  });

  it("explains reading settings that cannot be loaded or saved", async () => {
    backend.getReaderBarsSettings.mockRejectedValue("");
    backend.savePageLayoutSettings.mockRejectedValue(new Error("layout unavailable"));
    render(<SettingsWindowApp />);
    await openTab("読書");

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "読書設定を読み込めませんでした。",
    );
    fireEvent.click(await whenEnabled(screen.findByRole("button", { name: "両開き" })));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveProperty("textContent", "layout unavailable"),
    );
    expect(screen.getByRole("button", { name: "片開き" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("saves the EPUB text settings", async () => {
    render(<SettingsWindowApp />);
    await openTab("読書");

    const font = await whenEnabled(screen.findByRole("combobox", { name: "フォント" }));
    fireEvent.change(font, { target: { value: "serif" } });
    await waitFor(() =>
      expect(feature.saveEpubTextSettings).toHaveBeenLastCalledWith({
        ...epubText,
        epubFont: "serif",
      }),
    );

    fireEvent.click(await whenEnabled(screen.getByRole("button", { name: "文字を大きく" })));
    await waitFor(() =>
      expect(feature.saveEpubTextSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({ epubFontScale: 110 }),
      ),
    );
    expect(screen.getByText("110%")).toBeTruthy();
    fireEvent.click(await whenEnabled(screen.getByRole("button", { name: "文字を小さく" })));
    await waitFor(() => expect(screen.getByText("100%")).toBeTruthy());

    const lineHeight = screen.getByRole("group", { name: "行間" });
    fireEvent.click(await whenEnabled(lineHeight.querySelectorAll("button")[2]!));
    await waitFor(() =>
      expect(feature.saveEpubTextSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({ epubLineHeight: "wide" }),
      ),
    );
    const margins = screen.getByRole("group", { name: "余白" });
    fireEvent.click(await whenEnabled(margins.querySelectorAll("button")[0]!));
    await waitFor(() =>
      expect(feature.saveEpubTextSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({ epubMargin: "narrow" }),
      ),
    );
  });

  it("stops the text size at its limits", async () => {
    feature.getEpubTextSettings.mockResolvedValue({ ...epubText, epubFontScale: 200 });
    render(<SettingsWindowApp />);
    await openTab("読書");

    expect(await screen.findByText("200%")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "文字を大きく" })).toHaveProperty("disabled", true),
    );
    expect(screen.getByRole("button", { name: "文字を小さく" })).toHaveProperty("disabled", false);
  });

  it("lists the system voices and saves the voice and speed", async () => {
    stubSpeech([
      { name: "Kyoko", lang: "ja-JP", voiceURI: "Kyoko" } as SpeechSynthesisVoice,
      { name: "Samantha", lang: "en-US", voiceURI: "Samantha" } as SpeechSynthesisVoice,
    ]);
    backend.getReadAloudSettings.mockResolvedValue({ voice: "Gone", rate: 1 });
    render(<SettingsWindowApp />);
    await openTab("読書");

    const voice = await whenEnabled(screen.findByRole("combobox", { name: "声" }));
    await waitFor(() => expect(voice).toHaveProperty("value", "Gone"));
    expect([...voice.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
      "本の言語に合わせる",
      "Kyoko (ja-JP)",
      "Samantha (en-US)",
      "Gone",
    ]);
    fireEvent.change(voice, { target: { value: "Kyoko" } });
    await waitFor(() =>
      expect(backend.saveReadAloudSettings).toHaveBeenLastCalledWith({ voice: "Kyoko", rate: 1 }),
    );

    fireEvent.click(await whenEnabled(screen.getByRole("button", { name: "1.25×" })));
    await waitFor(() =>
      expect(backend.saveReadAloudSettings).toHaveBeenLastCalledWith({
        voice: "Kyoko",
        rate: 1.25,
      }),
    );
  });

  it("offers only the automatic voice where speech is unavailable", async () => {
    render(<SettingsWindowApp />);
    await openTab("読書");

    const voice = await screen.findByRole("combobox", { name: "声" });
    expect([...voice.querySelectorAll("option")].map((option) => option.value)).toEqual([""]);
  });
});
