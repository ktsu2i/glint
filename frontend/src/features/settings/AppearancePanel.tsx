import { useTranslation } from "react-i18next";
import { CheckIcon } from "@phosphor-icons/react";
import type { AccentPreference, ThemePreference } from "../../shared/api/settings";
import { SettingsError, SettingsRow, SettingsSection, Toggle } from "./controls";
import { loadTint, saveTint } from "./settingsValues";
import type { useAccentSettings } from "./useAccentSettings";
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

type ThemeSetting = {
  value: ThemePreference;
  busy: boolean;
  error: string;
  change: (theme: ThemePreference) => Promise<void>;
};

export function AppearancePanel({
  theme,
  accent,
}: {
  theme: ThemeSetting;
  accent: ReturnType<typeof useAccentSettings>;
}) {
  const { t } = useTranslation();
  const tint = useSavedSetting({
    initial: false,
    load: loadTint,
    save: saveTint,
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
      <SettingsSection title={t("settings.theme")}>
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

      <SettingsSection title={t("settings.color")} note={t("settings.tintNote")}>
        <SettingsRow label={t("settings.accent")} description={t("settings.accentDescription")}>
          <div className="settings-swatches" role="group" aria-label={t("settings.accent")}>
            {accentOptions.map((option) => {
              const selected = accent.accent === option;
              return (
                <button
                  key={option}
                  type="button"
                  className={`settings-swatch is-${option}`}
                  aria-label={accentLabels[option]}
                  aria-pressed={selected}
                  disabled={accent.loading || accent.saving}
                  onClick={() => void accent.changeAccent(option)}
                >
                  {selected ? <CheckIcon size={10} weight="bold" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </SettingsRow>
        <SettingsRow label={t("settings.tint")}>
          <Toggle
            label={t("settings.tint")}
            checked={tint.value}
            disabled={tint.busy}
            onChange={(next) => void tint.change(next)}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={accent.error || tint.error} />
    </>
  );
}
