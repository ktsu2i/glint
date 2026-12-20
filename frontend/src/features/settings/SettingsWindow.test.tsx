import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubSpeech } from "../../test/speech";

const backend = vi.hoisted(() => ({
  getAccentSettings: vi.fn(),
  saveAccentSettings: vi.fn(),
  getIconSettings: vi.fn(),
  saveIconSettings: vi.fn(),
  getAppearanceSettings: vi.fn(),
  saveAppearanceSettings: vi.fn(),
  getLanguageSettings: vi.fn(),
  saveLanguageSettings: vi.fn(),
  getPageLayoutSettings: vi.fn(),
  savePageLayoutSettings: vi.fn(),
  getReaderBarsSettings: vi.fn(),
  saveReaderBarsSettings: vi.fn(),
  getReadAloudSettings: vi.fn(),
  saveReadAloudSettings: vi.fn(),
  getShortcutBindings: vi.fn(),
  saveShortcutBindings: vi.fn(),
  getShortcutHintsShown: vi.fn(),
  saveShortcutHintsShown: vi.fn(),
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
  getMcpCommand: async () => ({
    path: "/Applications/Glint.app/Contents/MacOS/Glint",
    args: ["mcp"],
  }),
  copyText: async () => {},
  openIconGallery: vi.fn(),
}));
const settingsEvents = vi.hoisted(() => ({
  appearance: [] as Array<(theme: string) => void>,
  icon: [] as Array<(icon: string) => void>,
}));

vi.mock("../../shared/api/settings", () => backend);
vi.mock("./api", () => feature);
vi.mock("../../shared/api/events", () => ({
  onAppearanceChanged: (callback: (theme: string) => void) => {
    settingsEvents.appearance.push(callback);
    return () => {};
  },
  onIconChanged: (callback: (icon: string) => void) => {
    settingsEvents.icon.push(callback);
    return () => {};
  },
  onAccentChanged: () => () => {},
  onReadAloudChanged: () => () => {},
  onShortcutsChanged: () => () => {},
  onShortcutHintsChanged: () => () => {},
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
  settingsEvents.icon = [];
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.accent;
  backend.getAppearanceSettings.mockResolvedValue({ theme: "dark" });
  backend.saveAppearanceSettings.mockImplementation(async (theme: string) => ({ theme }));
  backend.getAccentSettings.mockResolvedValue({ accent: "evergreen" });
  backend.saveAccentSettings.mockImplementation(async (accent: string) => ({ accent }));
  backend.getIconSettings.mockResolvedValue({ icon: "evergreen" });
  backend.saveIconSettings.mockImplementation(async (icon: string) => ({ icon }));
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
  backend.getReadAloudSettings.mockResolvedValue({ voice: "", japaneseVoice: "", rate: 1 });
  backend.saveReadAloudSettings.mockImplementation(async (settings: unknown) => settings);
  backend.getShortcutBindings.mockResolvedValue({});
  backend.saveShortcutBindings.mockImplementation(async (bindings: unknown) => bindings);
  backend.getShortcutHintsShown.mockResolvedValue(true);
  backend.saveShortcutHintsShown.mockImplementation(async (show: boolean) => show);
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

// A panel waits for what it loads, so let React finish rendering it.
async function openTab(name: string) {
  const tab = await screen.findByRole("tab", { name });
  await act(async () => {
    fireEvent.click(tab);
  });
}

async function renderSettings() {
  await act(async () => {
    render(<SettingsWindowApp />);
  });
}

function optionLabels(select: HTMLElement) {
  return [...select.querySelectorAll("option")].map((option) => option.textContent);
}

function optionValues(name: string) {
  return [...screen.getByRole("combobox", { name }).querySelectorAll("option")].map((o) => o.value);
}

describe("SettingsWindow", () => {
  it("opens on the general settings and moves between tabs", async () => {
    await renderSettings();

    expect(await screen.findByRole("heading", { name: "一般", level: 1 })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "一般" }).getAttribute("aria-selected")).toBe("true");
    await openTab("一般");
    expect(feature.getAppInfo).toHaveBeenCalledTimes(1);
    await openTab("表示");
    expect(screen.getByRole("heading", { name: "表示", level: 1 })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "モード", level: 2 })).toBeTruthy();
    await openTab("読書");
    expect(screen.getByRole("heading", { name: "読書", level: 1 })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "本を開いたとき", level: 2 })).toBeTruthy();
    await openTab("ショートカット");
    expect(screen.getByRole("heading", { name: "ショートカット", level: 1 })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "リーダー", level: 2 })).toBeTruthy();
    await openTab("AI");
    expect(screen.getByRole("heading", { name: "AI", level: 1 })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "MCP", level: 2 })).toBeTruthy();
    expect((await screen.findByLabelText("Codex", { selector: "pre" })).textContent).toContain(
      "[mcp_servers.glint]",
    );
    // The update setting can change, so the General panel loads the app information again.
    await openTab("一般");
    expect(feature.getAppInfo).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("heading", { name: "一般", level: 1 })).toBeTruthy();
  });

  it("saves the interface language", async () => {
    await renderSettings();

    const language = await whenEnabled(screen.findByRole("combobox", { name: "表示言語" }));
    await waitFor(() => expect(language).toHaveProperty("value", "ja"));
    fireEvent.change(language, { target: { value: "en" } });

    await waitFor(() => expect(backend.saveLanguageSettings).toHaveBeenCalledWith("en"));
    expect(await screen.findByRole("heading", { name: "General", level: 1 })).toBeTruthy();
  });

  it("keeps the previous language when saving fails", async () => {
    backend.saveLanguageSettings.mockRejectedValue(new Error("language storage unavailable"));
    await renderSettings();

    const language = await whenEnabled(screen.findByRole("combobox", { name: "表示言語" }));
    fireEvent.change(language, { target: { value: "en" } });

    expect(await screen.findByText("language storage unavailable")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "一般", level: 1 })).toBeTruthy();
  });

  it("saves the library sort order and rolls it back when saving fails", async () => {
    feature.getLibrarySortOrder.mockResolvedValue("title");
    await renderSettings();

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
    await renderSettings();

    const sort = await whenEnabled(screen.findByRole("combobox", { name: "本の並び順" }));
    fireEvent.change(sort, { target: { value: "shelf" } });

    expect(feature.saveLibrarySortOrder).not.toHaveBeenCalled();
  });

  it("shows where the library lives and opens it in Finder", async () => {
    await renderSettings();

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
    await renderSettings();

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
    await renderSettings();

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
    await renderSettings();

    expect(await screen.findByText("このビルドは自動でアップデートできません。")).toBeTruthy();
    expect(screen.getByText("Glint dev")).toBeTruthy();
    expect(screen.queryByRole("switch", { name: "アップデートを自動で確認" })).toBeNull();
    expect(screen.queryByRole("button", { name: "今すぐ確認" })).toBeNull();
  });

  it("explains app information that cannot be loaded", async () => {
    feature.getAppInfo.mockRejectedValue(new Error("no info"));
    await renderSettings();

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "no info");
    expect(screen.queryByRole("heading", { name: "アップデート" })).toBeNull();
  });

  it("restores, applies, and saves the theme, and follows changes from elsewhere", async () => {
    await renderSettings();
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
    await renderSettings();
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
    await renderSettings();
    await openTab("表示");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", message);
  });

  it("shows the six themes, and saves and applies the chosen one", async () => {
    backend.getAccentSettings.mockResolvedValue({ accent: "cobalt" });
    await renderSettings();
    await waitFor(() => expect(document.documentElement.dataset.accent).toBe("cobalt"));
    await openTab("表示");

    const themes = within(await screen.findByRole("group", { name: "テーマ" }));
    expect(themes.getAllByRole("button")).toHaveLength(6);
    expect(themes.getByRole("button", { name: "コバルト" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    const ember = await whenEnabled(themes.getByRole("button", { name: "エンバー" }));
    fireEvent.click(ember);

    await waitFor(() => expect(backend.saveAccentSettings).toHaveBeenCalledWith("ember"));
    await waitFor(() => expect(ember.getAttribute("aria-pressed")).toBe("true"));
    expect(document.documentElement.dataset.accent).toBe("ember");
    expect(backend.saveIconSettings).not.toHaveBeenCalled();
  });

  it("explains a failed theme save", async () => {
    backend.saveAccentSettings.mockRejectedValue(new Error("theme unavailable"));
    await renderSettings();
    await openTab("表示");

    const themes = within(await screen.findByRole("group", { name: "テーマ" }));
    fireEvent.click(await whenEnabled(themes.getByRole("button", { name: "コーラル" })));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "theme unavailable");
    expect(
      themes.getByRole("button", { name: "エバーグリーン" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(document.documentElement.dataset.accent).toBe("evergreen");
  });

  it("shows the dark and white app icons and saves the chosen one apart from the theme", async () => {
    backend.getAccentSettings.mockResolvedValue({ accent: "violet" });
    backend.getIconSettings.mockResolvedValue({ icon: "ember" });
    await renderSettings();
    await openTab("表示");

    const group = await screen.findByRole("group", { name: "アイコン" });
    const icons = within(group);
    expect(group.querySelectorAll("button img")).toHaveLength(12);
    const ember = await whenEnabled(icons.getByRole("button", { name: "エンバー" }));
    expect(ember.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(icons.getByRole("button", { name: "コーラル" }));

    await waitFor(() => expect(backend.saveIconSettings).toHaveBeenCalledWith("coral"));
    await waitFor(() =>
      expect(icons.getByRole("button", { name: "コーラル" }).getAttribute("aria-pressed")).toBe(
        "true",
      ),
    );
    fireEvent.click(icons.getByRole("button", { name: "コーラル（白）" }));

    await waitFor(() => expect(backend.saveIconSettings).toHaveBeenCalledWith("coral-light"));
    await waitFor(() =>
      expect(
        icons.getByRole("button", { name: "コーラル（白）" }).getAttribute("aria-pressed"),
      ).toBe("true"),
    );
    expect(icons.getByRole("button", { name: "コーラル" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(document.documentElement.dataset.accent).toBe("violet");
    expect(backend.saveAccentSettings).not.toHaveBeenCalled();
  });

  it("opens the gallery and names an icon chosen there", async () => {
    feature.openIconGallery.mockResolvedValue(undefined);
    await renderSettings();
    await openTab("表示");

    const icons = within(await screen.findByRole("group", { name: "アイコン" }));
    await whenEnabled(icons.getByRole("button", { name: "エバーグリーン" }));
    expect(screen.queryByText(/使用中/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "ギャラリーを見る…" }));
    expect(feature.openIconGallery).toHaveBeenCalledOnce();

    act(() => settingsEvents.icon.forEach((callback) => callback("gold-foil")));
    expect(await screen.findByText("使用中：ゴールド")).toBeTruthy();
    expect(icons.getByRole("button", { name: "エバーグリーン" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    act(() => settingsEvents.icon.forEach((callback) => callback("cobalt-light")));
    expect(screen.queryByText(/使用中/)).toBeNull();
    expect(icons.getByRole("button", { name: "コバルト（白）" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("explains a failed icon save", async () => {
    backend.saveIconSettings.mockRejectedValue(new Error("icon unavailable"));
    await renderSettings();
    await openTab("表示");

    const icons = within(await screen.findByRole("group", { name: "アイコン" }));
    fireEvent.click(await whenEnabled(icons.getByRole("button", { name: "グラファイト" })));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "icon unavailable");
    expect(icons.getByRole("button", { name: "エバーグリーン" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("saves the default page layout and the toolbars", async () => {
    await renderSettings();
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
    await renderSettings();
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
    await renderSettings();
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
    await renderSettings();
    await openTab("読書");

    expect(await screen.findByText("200%")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "文字を大きく" })).toHaveProperty("disabled", true),
    );
    expect(screen.getByRole("button", { name: "文字を小さく" })).toHaveProperty("disabled", false);
  });

  it("lists the voices by language and saves the voices and speed", async () => {
    stubSpeech([
      { name: "Kyoko", lang: "ja-JP", voiceURI: "Kyoko" } as SpeechSynthesisVoice,
      { name: "Samantha", lang: "en-US", voiceURI: "Samantha" } as SpeechSynthesisVoice,
    ]);
    backend.getReadAloudSettings.mockResolvedValue({ voice: "Gone", japaneseVoice: "", rate: 1 });
    await renderSettings();
    await openTab("読書");

    const japanese = await whenEnabled(screen.findByRole("combobox", { name: "日本語の声" }));
    const voice = screen.getByRole("combobox", { name: "ほかの言語の声" });
    await waitFor(() => expect(voice).toHaveProperty("value", "Gone"));
    expect(japanese).toHaveProperty("value", "glint:chibi:mio");
    expect(optionLabels(japanese)).toEqual([
      "Mio（Glint 内蔵）",
      "Yamato（Glint 内蔵）",
      "Kyoko (ja-JP)",
    ]);
    expect(optionLabels(voice)).toEqual(["本の言語に合わせる", "Samantha (en-US)", "Gone"]);

    fireEvent.change(japanese, { target: { value: "glint:chibi:yamato" } });
    await waitFor(() =>
      expect(backend.saveReadAloudSettings).toHaveBeenLastCalledWith({
        voice: "Gone",
        japaneseVoice: "glint:chibi:yamato",
        rate: 1,
      }),
    );
    fireEvent.change(voice, { target: { value: "Samantha" } });
    await waitFor(() =>
      expect(backend.saveReadAloudSettings).toHaveBeenLastCalledWith({
        voice: "Samantha",
        japaneseVoice: "glint:chibi:yamato",
        rate: 1,
      }),
    );

    fireEvent.click(await whenEnabled(screen.getByRole("button", { name: "1.25×" })));
    await waitFor(() =>
      expect(backend.saveReadAloudSettings).toHaveBeenLastCalledWith({
        voice: "Samantha",
        japaneseVoice: "glint:chibi:yamato",
        rate: 1.25,
      }),
    );
  });

  it("keeps a saved Japanese voice this Mac no longer has", async () => {
    backend.getReadAloudSettings.mockResolvedValue({ voice: "", japaneseVoice: "Gone", rate: 1 });
    await renderSettings();
    await openTab("読書");

    const japanese = await screen.findByRole("combobox", { name: "日本語の声" });
    await waitFor(() => expect(japanese).toHaveProperty("value", "Gone"));
  });

  it("offers only Glint's voices and the automatic voice where speech is unavailable", async () => {
    await renderSettings();
    await openTab("読書");

    await screen.findByRole("combobox", { name: "ほかの言語の声" });
    expect(optionValues("ほかの言語の声")).toEqual([""]);
    expect(optionValues("日本語の声")).toEqual(["glint:chibi:mio", "glint:chibi:yamato"]);
  });
});
