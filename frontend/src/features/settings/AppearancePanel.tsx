import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { AccentPreference, IconPreference, ThemePreference } from "../../shared/api/settings";
import { onIconChanged } from "../../shared/api/events";
import { openIconGallery } from "./api";
import { SettingsError, SettingsSection } from "./controls";
import { accentOptions, basicIcons, iconArt, iconName } from "./iconCatalog";
import { loadIcon, saveIcon } from "./settingsValues";
import { useSavedSetting } from "./useSavedSetting";

const themeOptions: ThemePreference[] = ["light", "dark", "system"];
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
  const icon = useSavedSetting<IconPreference>({
    initial: "evergreen",
    load: loadIcon,
    save: saveIcon,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });
  const { setValue: setIcon } = icon;
  useEffect(() => onIconChanged(setIcon), [setIcon]);
  const fromGallery = !basicIcons.includes(icon.value);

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
          {basicIcons.map((option) => (
            <button
              key={option}
              type="button"
              className="settings-app-icon"
              aria-label={iconName(option, t)}
              aria-pressed={icon.value === option}
              disabled={icon.busy}
              onClick={() => void icon.change(option)}
            >
              <img src={iconArt(option).src} alt="" width={56} height={56} />
            </button>
          ))}
        </div>
        <div className="settings-app-icon-more">
          {fromGallery ? (
            <>
              <img
                src={iconArt(icon.value).src}
                alt=""
                width={28}
                height={28}
                className="is-padded"
              />
              <span>{t("settings.appIconInUse", { name: iconName(icon.value, t) })}</span>
            </>
          ) : null}
          <button type="button" className="settings-button" onClick={() => void openIconGallery()}>
            {t("settings.browseIcons")}
          </button>
        </div>
      </SettingsSection>
      <SettingsError message={icon.error} />
    </>
  );
}
