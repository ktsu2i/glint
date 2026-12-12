import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpenIcon, GearSixIcon, PaletteIcon, PlugsConnectedIcon } from "@phosphor-icons/react";
import type { AccentPreference, ThemePreference } from "../../shared/api/settings";
import { onAppearanceChanged } from "../../shared/api/events";
import { I18nProvider } from "../../shared/i18n/i18n";
import { AppearancePanel } from "./AppearancePanel";
import { GeneralPanel } from "./GeneralPanel";
import { McpSettingsPanel } from "./McpSettingsPanel";
import { ReadingPanel } from "./ReadingPanel";
import { loadAccent, loadTheme, saveAccent, saveTheme } from "./settingsValues";
import { syncDocumentAccent, syncDocumentTheme } from "./theme";
import { useSavedSetting } from "./useSavedSetting";
import "./settings.css";

type SettingsTab = "general" | "appearance" | "reading" | "integrations";

const tabs: Array<{ id: SettingsTab; icon: typeof GearSixIcon }> = [
  { id: "general", icon: GearSixIcon },
  { id: "appearance", icon: PaletteIcon },
  { id: "reading", icon: BookOpenIcon },
  { id: "integrations", icon: PlugsConnectedIcon },
];

export function SettingsWindow() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<SettingsTab>("general");
  // The mode and the color theme style this window too, so they live above the panels.
  const theme = useSavedSetting<ThemePreference>({
    initial: "system",
    load: loadTheme,
    save: saveTheme,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  const accent = useSavedSetting<AccentPreference>({
    initial: "evergreen",
    load: loadAccent,
    save: saveAccent,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  const { setValue: setTheme } = theme;

  useLayoutEffect(() => syncDocumentTheme(theme.value), [theme.value]);
  useLayoutEffect(() => syncDocumentAccent(accent.value), [accent.value]);
  useEffect(() => onAppearanceChanged(setTheme), [setTheme]);

  const tabLabels: Record<SettingsTab, string> = {
    general: t("settings.general"),
    appearance: t("settings.appearance"),
    reading: t("settings.reading"),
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
              onClick={() => setTab(id)}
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
          {tab === "general" ? (
            <GeneralPanel />
          ) : tab === "appearance" ? (
            <AppearancePanel theme={theme} accent={accent} />
          ) : tab === "reading" ? (
            <ReadingPanel />
          ) : (
            <McpSettingsPanel />
          )}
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
