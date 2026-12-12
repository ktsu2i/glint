import { useTranslation } from "react-i18next";
import type { AccentPreference, ThemePreference } from "../../shared/api/settings";
import cobalt from "./appicons/cobalt.png";
import coral from "./appicons/coral.png";
import ember from "./appicons/ember.png";
import evergreen from "./appicons/evergreen.png";
import graphite from "./appicons/graphite.png";
import violet from "./appicons/violet.png";
import { SettingsError, SettingsSection } from "./controls";
import { loadIcon, saveIcon } from "./settingsValues";
import { useSavedSetting } from "./useSavedSetting";

const themeOptions: ThemePreference[] = ["light", "dark", "system"];
const accentOptions: AccentPreference[] = [
  "evergreen",
  "violet",
  "ember",
  "cobalt",
  "coral",
  "graphite",
];
const iconImages: Record<AccentPreference, string> = {
  evergreen,
  violet,
  ember,
  cobalt,
  coral,
  graphite,
};

type SavedChoice<T> = {
  value: T;
  busy: boolean;
  error: string;
  change: (value: T) => Promise<void>;
};

export function AppearancePanel({
  theme,
  accent,
}: {
  theme: SavedChoice<ThemePreference>;
  accent: SavedChoice<AccentPreference>;
}) {
  const { t } = useTranslation();
  const icon = useSavedSetting<AccentPreference>({
    initial: "evergreen",
    load: loadIcon,
    save: saveIcon,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });

  const themeLabels: Record<ThemePreference, string> = {
    light: t("settings.themeLight"),
    dark: t("settings.themeDark"),
    system: t("settings.themeSystem"),
  };
  const accentLabels: Record<AccentPreference, string> = {
    evergreen: t("settings.accentEvergreen"),
    violet: t("settings.accentViolet"),
    ember: t("settings.accentEmber"),
    cobalt: t("settings.accentCobalt"),
    coral: t("settings.accentCoral"),
    graphite: t("settings.accentGraphite"),
  };

  return (
    <>
      <SettingsSection title={t("settings.theme")} note={t("settings.themeNote")}>
        <div className="settings-themes" role="group" aria-label={t("settings.theme")}>
          {themeOptions.map((option) => (
            <button
              key={option}
              type="button"
              className={`settings-theme is-${option}`}
              aria-pressed={theme.value === option}
              disabled={theme.busy}
              onClick={() => void theme.change(option)}
            >
              <span className="settings-theme-preview" aria-hidden="true">
                <span />
                <span />
              </span>
              <span>{themeLabels[option]}</span>
            </button>
          ))}
        </div>
      </SettingsSection>
      <SettingsError message={theme.error} />

      <SettingsSection title={t("settings.accent")} note={t("settings.accentNote")}>
        <div className="settings-accents" role="group" aria-label={t("settings.accent")}>
          {accentOptions.map((option) => (
            <button
              key={option}
              type="button"
              className={`settings-accent is-${option}`}
              aria-label={accentLabels[option]}
              aria-pressed={accent.value === option}
              disabled={accent.busy}
              onClick={() => void accent.change(option)}
            >
              <span className="settings-accent-swatch" aria-hidden="true" />
            </button>
          ))}
        </div>
      </SettingsSection>
      <SettingsError message={accent.error} />

      <SettingsSection title={t("settings.appIcon")} note={t("settings.appIconNote")}>
        <div className="settings-app-icons" role="group" aria-label={t("settings.appIcon")}>
          {accentOptions.map((option) => (
            <button
              key={option}
              type="button"
              className="settings-app-icon"
              aria-label={accentLabels[option]}
              aria-pressed={icon.value === option}
              disabled={icon.busy}
              onClick={() => void icon.change(option)}
            >
              <img src={iconImages[option]} alt="" width={56} height={56} />
            </button>
          ))}
        </div>
      </SettingsSection>
      <SettingsError message={icon.error} />
    </>
  );
}
