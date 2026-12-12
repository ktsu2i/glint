import { useEffect, useLayoutEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BookOpenIcon,
  CheckIcon,
  PaletteIcon,
  PlugsConnectedIcon,
  TranslateIcon,
} from "@phosphor-icons/react";
import type { PageLayout } from "../../shared/api/books";
import {
  getAppearanceSettings,
  getPageLayoutSettings,
  getReaderBarsSettings,
  saveAppearanceSettings,
  savePageLayoutSettings,
  saveReaderBarsSettings,
  type AccentPreference,
  type LanguagePreference,
  type ThemePreference,
} from "../../shared/api/settings";
import { onAppearanceChanged } from "../../shared/api/events";
import { I18nProvider, useLanguageSettings } from "../../shared/i18n/i18n";
import { McpSettingsPanel } from "./McpSettingsPanel";
import { syncDocumentTheme } from "./theme";
import { useAccentSettings } from "./useAccentSettings";
import "./settings.css";

type SettingsTab = "appearance" | "language" | "reading" | "mcp";

const themeOptions: ThemePreference[] = ["light", "dark", "system"];
const accentOptions: AccentPreference[] = [
  "evergreen",
  "violet",
  "ember",
  "cobalt",
  "coral",
  "graphite",
];
const languageOptions: LanguagePreference[] = ["en", "ja"];
const layoutOptions: PageLayout[] = ["single", "spread"];
type BarsOption = "show" | "hide";
const barsOptions: BarsOption[] = ["show", "hide"];

function errorMessage(reason: unknown, fallback: string): string {
  if (reason instanceof Error) return reason.message;
  if (typeof reason === "string" && reason.trim() !== "") return reason;
  return fallback;
}

export function SettingsWindow() {
  const { t } = useTranslation();
  const {
    language,
    loading: languageLoading,
    error: languageError,
    changeLanguage,
  } = useLanguageSettings();
  const {
    accent,
    loading: accentLoading,
    saving: savingAccent,
    error: accentError,
    changeAccent,
  } = useAccentSettings();
  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [theme, setTheme] = useState<ThemePreference>("system");
  const [themeLoading, setThemeLoading] = useState(true);
  const [themeError, setThemeError] = useState("");
  const [savingTheme, setSavingTheme] = useState(false);
  const [savingLanguage, setSavingLanguage] = useState(false);
  const [layout, setLayout] = useState<PageLayout>("single");
  const [layoutLoading, setLayoutLoading] = useState(true);
  const [layoutError, setLayoutError] = useState("");
  const [savingLayout, setSavingLayout] = useState(false);
  const [showBarsOnOpen, setShowBarsOnOpen] = useState(true);
  const [barsLoading, setBarsLoading] = useState(true);
  const [barsError, setBarsError] = useState("");
  const [savingBars, setSavingBars] = useState(false);

  useLayoutEffect(() => syncDocumentTheme(theme), [theme]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getAppearanceSettings();
        if (active) setTheme(loaded.theme);
      } catch (reason) {
        if (active) setThemeError(errorMessage(reason, t("error.loadAppearance")));
      } finally {
        if (active) setThemeLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => onAppearanceChanged(setTheme), []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getPageLayoutSettings();
        if (active) setLayout(loaded.defaultLayout);
      } catch (reason) {
        if (active) setLayoutError(errorMessage(reason, t("error.loadReading")));
      } finally {
        if (active) setLayoutLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getReaderBarsSettings();
        if (active) setShowBarsOnOpen(loaded.showOnOpen);
      } catch (reason) {
        if (active) setBarsError(errorMessage(reason, t("error.loadReading")));
      } finally {
        if (active) setBarsLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  async function handleThemeChange(next: ThemePreference) {
    if (next === theme) return;
    const previous = theme;
    setTheme(next);
    setThemeError("");
    setSavingTheme(true);
    try {
      const saved = await saveAppearanceSettings(next);
      setTheme(saved.theme);
    } catch (reason) {
      setTheme(previous);
      setThemeError(errorMessage(reason, t("error.saveAppearance")));
    } finally {
      setSavingTheme(false);
    }
  }

  async function handleLayoutChange(next: PageLayout) {
    if (next === layout) return;
    const previous = layout;
    setLayout(next);
    setLayoutError("");
    setSavingLayout(true);
    try {
      const saved = await savePageLayoutSettings(next);
      setLayout(saved.defaultLayout);
    } catch (reason) {
      setLayout(previous);
      setLayoutError(errorMessage(reason, t("error.saveReading")));
    } finally {
      setSavingLayout(false);
    }
  }

  async function handleBarsChange(next: boolean) {
    if (next === showBarsOnOpen) return;
    const previous = showBarsOnOpen;
    setShowBarsOnOpen(next);
    setBarsError("");
    setSavingBars(true);
    try {
      const saved = await saveReaderBarsSettings(next);
      setShowBarsOnOpen(saved.showOnOpen);
    } catch (reason) {
      setShowBarsOnOpen(previous);
      setBarsError(errorMessage(reason, t("error.saveReading")));
    } finally {
      setSavingBars(false);
    }
  }

  async function handleLanguageChange(next: LanguagePreference) {
    if (next === language) return;
    setSavingLanguage(true);
    try {
      await changeLanguage(next);
    } catch {
    } finally {
      setSavingLanguage(false);
    }
  }

  const themeCopy: Record<ThemePreference, [string, string]> = {
    light: [t("settings.themeLight"), t("settings.themeLightDescription")],
    dark: [t("settings.themeDark"), t("settings.themeDarkDescription")],
    system: [t("settings.themeSystem"), t("settings.themeSystemDescription")],
  };
  const accentLabels: Record<AccentPreference, string> = {
    evergreen: t("settings.accentEvergreen"),
    violet: t("settings.accentViolet"),
    ember: t("settings.accentEmber"),
    cobalt: t("settings.accentCobalt"),
    coral: t("settings.accentCoral"),
    graphite: t("settings.accentGraphite"),
  };
  const languageCopy: Record<LanguagePreference, [string, string]> = {
    en: [t("settings.english"), t("settings.englishDescription")],
    ja: [t("settings.japanese"), t("settings.japaneseDescription")],
  };
  const layoutCopy: Record<PageLayout, [string, string]> = {
    single: [t("settings.layoutSingle"), t("settings.layoutSingleDescription")],
    spread: [t("settings.layoutSpread"), t("settings.layoutSpreadDescription")],
  };
  const barsCopy: Record<BarsOption, [string, string]> = {
    show: [t("settings.barsShow"), t("settings.barsShowDescription")],
    hide: [t("settings.barsHide"), t("settings.barsHideDescription")],
  };
  const tabLabels: Record<SettingsTab, string> = {
    appearance: t("settings.appearance"),
    language: t("settings.language"),
    reading: t("settings.reading"),
    mcp: t("settings.mcp"),
  };
  const tabs: Array<{ id: SettingsTab; icon: typeof PaletteIcon }> = [
    { id: "appearance", icon: PaletteIcon },
    { id: "language", icon: TranslateIcon },
    { id: "reading", icon: BookOpenIcon },
    { id: "mcp", icon: PlugsConnectedIcon },
  ];

  return (
    <main className="settings-window ambient">
      <header className="settings-window-header">
        <h1>{tabLabels[tab]}</h1>
        <div className="settings-tabs" role="tablist" aria-label={t("settings.items")}>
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
              <Icon size={22} weight={tab === id ? "fill" : "regular"} aria-hidden="true" />
              <span>{tabLabels[id]}</span>
            </button>
          ))}
        </div>
      </header>

      {tab === "appearance" ? (
        <section
          className="settings-panel"
          role="tabpanel"
          id="settings-panel-appearance"
          aria-labelledby="settings-tab-appearance"
        >
          <div className="settings-panel-heading">
            <h2>{t("settings.themeOptions")}</h2>
            <p>{t("settings.appearanceDescription")}</p>
          </div>
          {themeError && (
            <p className="settings-error" role="alert">
              {themeError}
            </p>
          )}
          <div
            className="settings-theme-options"
            role="group"
            aria-label={t("settings.themeOptions")}
          >
            {themeOptions.map((option) => {
              const [label, description] = themeCopy[option];
              const selected = theme === option;
              return (
                <button
                  key={option}
                  type="button"
                  className={`settings-theme-option is-${option}`}
                  aria-label={label}
                  aria-describedby={`settings-theme-${option}-description`}
                  aria-pressed={selected}
                  disabled={themeLoading || savingTheme}
                  onClick={() => void handleThemeChange(option)}
                >
                  <span className="settings-theme-preview" aria-hidden="true">
                    <span />
                    <span />
                  </span>
                  <span className="settings-option-copy" aria-hidden="true">
                    <strong>{label}</strong>
                    <small id={`settings-theme-${option}-description`}>{description}</small>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="settings-panel-heading">
            <h2>{t("settings.accent")}</h2>
            <p>{t("settings.accentDescription")}</p>
          </div>
          {accentError && (
            <p className="settings-error" role="alert">
              {accentError}
            </p>
          )}
          <div className="settings-accent-options" role="group" aria-label={t("settings.accent")}>
            {accentOptions.map((option) => {
              const selected = accent === option;
              return (
                <button
                  key={option}
                  type="button"
                  className={`settings-accent-option is-${option}`}
                  aria-pressed={selected}
                  disabled={accentLoading || savingAccent}
                  onClick={() => void changeAccent(option)}
                >
                  <span className="settings-accent-swatch" aria-hidden="true">
                    {selected ? <CheckIcon size={14} weight="bold" /> : null}
                  </span>
                  <span>{accentLabels[option]}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : tab === "mcp" ? (
        <McpSettingsPanel />
      ) : tab === "reading" ? (
        <section
          className="settings-panel"
          role="tabpanel"
          id="settings-panel-reading"
          aria-labelledby="settings-tab-reading"
        >
          <div className="settings-panel-heading">
            <h2>{t("settings.layoutDefaults")}</h2>
            <p>{t("settings.layoutDefaultsDescription")}</p>
          </div>
          {layoutError && (
            <p className="settings-error" role="alert">
              {layoutError}
            </p>
          )}
          <div
            className="settings-choice-options"
            role="group"
            aria-label={t("settings.layoutDefaults")}
          >
            {layoutOptions.map((option) => {
              const [label, description] = layoutCopy[option];
              const selected = layout === option;
              return (
                <button
                  key={option}
                  type="button"
                  className="settings-choice-option"
                  aria-pressed={selected}
                  disabled={layoutLoading || savingLayout}
                  onClick={() => void handleLayoutChange(option)}
                >
                  <span className="settings-check" aria-hidden="true">
                    {selected ? <CheckIcon size={11} weight="bold" /> : null}
                  </span>
                  <span className="settings-option-copy">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="settings-panel-heading">
            <h2>{t("settings.barsOnOpen")}</h2>
            <p>{t("settings.barsOnOpenDescription")}</p>
          </div>
          {barsError && (
            <p className="settings-error" role="alert">
              {barsError}
            </p>
          )}
          <div
            className="settings-choice-options"
            role="group"
            aria-label={t("settings.barsOnOpen")}
          >
            {barsOptions.map((option) => {
              const [label, description] = barsCopy[option];
              const show = option === "show";
              const selected = showBarsOnOpen === show;
              return (
                <button
                  key={option}
                  type="button"
                  className="settings-choice-option"
                  aria-pressed={selected}
                  disabled={barsLoading || savingBars}
                  onClick={() => void handleBarsChange(show)}
                >
                  <span className="settings-check" aria-hidden="true">
                    {selected ? <CheckIcon size={11} weight="bold" /> : null}
                  </span>
                  <span className="settings-option-copy">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <section
          className="settings-panel"
          role="tabpanel"
          id="settings-panel-language"
          aria-labelledby="settings-tab-language"
        >
          <div className="settings-panel-heading">
            <h2>{t("settings.languageOptions")}</h2>
            <p>{t("settings.languageDescription")}</p>
          </div>
          {(languageError || savingLanguage) && (
            <p
              className={languageError ? "settings-error" : "settings-saving"}
              role={languageError ? "alert" : "status"}
            >
              {languageError || t("settings.languageSaving")}
            </p>
          )}
          <div
            className="settings-choice-options"
            role="group"
            aria-label={t("settings.languageOptions")}
          >
            {languageOptions.map((option) => {
              const [label, description] = languageCopy[option];
              const selected = language === option;
              return (
                <button
                  key={option}
                  type="button"
                  className="settings-choice-option"
                  aria-pressed={selected}
                  disabled={languageLoading || savingLanguage}
                  onClick={() => void handleLanguageChange(option)}
                >
                  <span className="settings-check" aria-hidden="true">
                    {selected ? <CheckIcon size={11} weight="bold" /> : null}
                  </span>
                  <span className="settings-option-copy">
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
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
