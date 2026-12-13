import { Suspense, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpenIcon,
  GearSixIcon,
  KeyboardIcon,
  PaletteIcon,
  PlugsConnectedIcon,
} from "@phosphor-icons/react";
import type { AccentPreference, ThemePreference } from "../../shared/api/settings";
import { accentStore, themeStore } from "../../shared/api/settingStores";
import { I18nProvider } from "../../shared/i18n/i18n";
import { AppearancePanel } from "./AppearancePanel";
import { GeneralPanel } from "./GeneralPanel";
import { McpSettingsPanel } from "./McpSettingsPanel";
import { ReadingPanel } from "./ReadingPanel";
import { saveAccent, saveTheme } from "./settingsValues";
import { ShortcutsPanel } from "./ShortcutsPanel";
import { syncDocumentAccent, syncDocumentTheme } from "./theme";
import { useSavedSetting } from "./useSavedSetting";
import { loadMcpCommand } from "./useMcpSettings";
import { loadAppInfo } from "./useSystemInfo";
import "./settings.css";

type SettingsTab = "general" | "appearance" | "reading" | "shortcuts" | "integrations";

const tabs: Array<{ id: SettingsTab; icon: typeof GearSixIcon }> = [
  { id: "general", icon: GearSixIcon },
  { id: "appearance", icon: PaletteIcon },
  { id: "reading", icon: BookOpenIcon },
  { id: "shortcuts", icon: KeyboardIcon },
  { id: "integrations", icon: PlugsConnectedIcon },
];

export function SettingsWindow() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<SettingsTab>("general");
  // The panels that show app information wait for it. The command that runs the MCP server
  // stays the same while the app runs; the update setting can change, so the General panel
  // loads it again each time it opens.
  const [appInfo, setAppInfo] = useState(loadAppInfo);
  const [mcpCommand] = useState(loadMcpCommand);

  function selectTab(next: SettingsTab) {
    if (next === tab) return;
    setTab(next);
    if (next === "general") setAppInfo(loadAppInfo());
  }
  // The mode and the color theme style this window too, so they live above the panels.
  const theme = useSavedSetting<ThemePreference>({
    store: themeStore,
    save: saveTheme,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  const accent = useSavedSetting<AccentPreference>({
    store: accentStore,
    save: saveAccent,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });

  useLayoutEffect(() => syncDocumentTheme(theme.value), [theme.value]);
  useLayoutEffect(() => syncDocumentAccent(accent.value), [accent.value]);

  const tabLabels: Record<SettingsTab, string> = {
    general: t("settings.general"),
    appearance: t("settings.appearance"),
    reading: t("settings.reading"),
    shortcuts: t("settings.shortcuts"),
    integrations: t("settings.integrations"),
  };

  return (
    <main className="settings-window">
      <nav className="settings-sidebar" aria-label={t("settings.items")}>
        <div className="settings-tabs" role="tablist" aria-orientation="vertical">
          {tabs.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`settings-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`settings-panel-${id}`}
              onClick={() => selectTab(id)}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{tabLabels[id]}</span>
            </button>
          ))}
        </div>
      </nav>
      <div className="settings-content">
        <header className="settings-header">
          <h1>{tabLabels[tab]}</h1>
        </header>
        <section
          className="settings-panel"
          role="tabpanel"
          id={`settings-panel-${tab}`}
          aria-labelledby={`settings-tab-${tab}`}
        >
          <Suspense fallback={null}>
            {tab === "general" ? (
              <GeneralPanel appInfo={appInfo} />
            ) : tab === "appearance" ? (
              <AppearancePanel theme={theme} accent={accent} />
            ) : tab === "reading" ? (
              <ReadingPanel />
            ) : tab === "shortcuts" ? (
              <ShortcutsPanel />
            ) : (
              <McpSettingsPanel mcpCommand={mcpCommand} />
            )}
          </Suspense>
        </section>
      </div>
    </main>
  );
}

export function SettingsWindowApp() {
  return (
    <I18nProvider>
      <SettingsWindow />
    </I18nProvider>
  );
}
