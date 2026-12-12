import { useTranslation } from "react-i18next";
import type { AccentPreference, ThemePreference } from "../../shared/api/settings";
import cobalt from "./appicons/cobalt.png";
import coral from "./appicons/coral.png";
import ember from "./appicons/ember.png";
import evergreen from "./appicons/evergreen.png";
import graphite from "./appicons/graphite.png";
import violet from "./appicons/violet.png";
import { SettingsError, SettingsSection } from "./controls";
import { loadAppIcon, saveAppIcon } from "./settingsValues";
import { useSavedSetting } from "./useSavedSetting";

const themeOptions: ThemePreference[] = ["light", "dark", "system"];
const appIcons: Array<{ id: AccentPreference; image: string }> = [
  { id: "evergreen", image: evergreen },
  { id: "violet", image: violet },
  { id: "ember", image: ember },
  { id: "cobalt", image: cobalt },
  { id: "coral", image: coral },
  { id: "graphite", image: graphite },
];

type ThemeSetting = {
  value: ThemePreference;
  busy: boolean;
  error: string;
  change: (theme: ThemePreference) => Promise<void>;
};

export function AppearancePanel({ theme }: { theme: ThemeSetting }) {
  const { t } = useTranslation();
  const appIcon = useSavedSetting<AccentPreference>({
    initial: "evergreen",
    load: loadAppIcon,
    save: saveAppIcon,
    loadError: "error.loadAppearance",
    saveError: "error.saveAppearance",
  });

  const themeLabels: Record<ThemePreference, string> = {
    light: t("settings.themeLight"),
    dark: t("settings.themeDark"),
    system: t("settings.themeSystem"),
  };
  const iconLabels: Record<AccentPreference, string> = {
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

      <SettingsSection title={t("settings.appIcon")} note={t("settings.appIconNote")}>
        <div className="settings-app-icons" role="group" aria-label={t("settings.appIcon")}>
          {appIcons.map(({ id, image }) => (
            <button
              key={id}
              type="button"
              className="settings-app-icon"
              aria-label={iconLabels[id]}
              aria-pressed={appIcon.value === id}
              disabled={appIcon.busy}
              onClick={() => void appIcon.change(id)}
            >
              <img src={image} alt="" width={56} height={56} />
            </button>
          ))}
        </div>
      </SettingsSection>
      <SettingsError message={appIcon.error} />
    </>
  );
}
