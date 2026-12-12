import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { LanguagePreference } from "../../shared/api/settings";
import { useLanguageSettings } from "../../shared/i18n/i18n";
import { saveLibrarySortOrder, type AppInfo, type LibrarySortOrder } from "./api";
import { Select, SettingsError, SettingsRow, SettingsSection, Toggle } from "./controls";
import { librarySortStore } from "./settingsValues";
import { useSavedSetting } from "./useSavedSetting";
import { useSystemInfo } from "./useSystemInfo";
import type { Settled } from "../../shared/lib/settle";

const sortOrders: LibrarySortOrder[] = ["recent", "added", "title", "progress"];

export function GeneralPanel({ appInfo }: { appInfo: Promise<Settled<AppInfo>> }) {
  const { t } = useTranslation();
  const {
    language,
    loading: languageLoading,
    error: languageError,
    changeLanguage,
  } = useLanguageSettings();
  const [savingLanguage, setSavingLanguage] = useState(false);
  const sort = useSavedSetting<LibrarySortOrder>({
    store: librarySortStore,
    save: saveLibrarySortOrder,
    loadError: "error.loadLibrarySettings",
    saveError: "error.saveLibrarySettings",
  });
  const system = useSystemInfo(appInfo);

  async function handleLanguageChange(next: LanguagePreference) {
    setSavingLanguage(true);
    try {
      await changeLanguage(next);
    } catch {
      // The language settings report their own error.
    } finally {
      setSavingLanguage(false);
    }
  }

  const sortLabels: Record<LibrarySortOrder, string> = {
    recent: t("librarySort.recent"),
    added: t("librarySort.added"),
    title: t("librarySort.title"),
    progress: t("librarySort.progress"),
  };

  return (
    <>
      <SettingsSection
        title={t("settings.language")}
        note={savingLanguage ? t("settings.languageSaving") : t("settings.languageNote")}
      >
        <SettingsRow label={t("settings.interfaceLanguage")}>
          <Select
            label={t("settings.interfaceLanguage")}
            value={language}
            disabled={languageLoading || savingLanguage}
            options={[
              { value: "en", label: "English" },
              { value: "ja", label: "日本語" },
            ]}
            onChange={(next) => void handleLanguageChange(next)}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={languageError} />

      <SettingsSection title={t("settings.library")}>
        <SettingsRow label={t("settings.sortBooks")}>
          <Select
            label={t("settings.sortBooks")}
            value={sort.value}
            disabled={sort.busy}
            options={sortOrders.map((order) => ({ value: order, label: sortLabels[order] }))}
            onChange={(next) => void sort.change(next)}
          />
        </SettingsRow>
        <SettingsRow label={t("settings.libraryData")} description={system.info?.dataDirectory}>
          <button type="button" className="settings-button" onClick={() => void system.showData()}>
            {t("settings.showInFinder")}
          </button>
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={sort.error} />

      {system.info ? (
        <SettingsSection
          title={t("settings.updates")}
          note={system.info.updatesAvailable ? undefined : t("settings.updatesUnavailable")}
        >
          {system.info.updatesAvailable ? (
            <SettingsRow label={t("settings.automaticUpdates")}>
              <Toggle
                label={t("settings.automaticUpdates")}
                checked={system.info.automaticUpdateChecks}
                onChange={(next) => void system.changeAutomaticChecks(next)}
              />
            </SettingsRow>
          ) : null}
          <SettingsRow label={t("settings.version", { version: system.info.version })}>
            {system.info.updatesAvailable ? (
              <button
                type="button"
                className="settings-button"
                onClick={() => void system.checkNow()}
              >
                {t("settings.checkNow")}
              </button>
            ) : null}
          </SettingsRow>
        </SettingsSection>
      ) : null}
      <SettingsError message={system.error} />
    </>
  );
}
