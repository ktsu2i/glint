import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../../shared/i18n/error";
import {
  checkForUpdates,
  getAppInfo,
  saveAutomaticUpdateChecks,
  showDataDirectory,
  type AppInfo,
} from "./api";

/** The app's version, updates, and data folder for the General settings. */
export function useSystemInfo() {
  const { t } = useTranslation();
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getAppInfo();
        if (active) setInfo(loaded);
      } catch (reason) {
        if (active) setError(errorMessage(reason, t("error.loadAppInfo")));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  async function changeAutomaticChecks(next: boolean) {
    if (!info) return;
    const previous = info;
    setInfo({ ...info, automaticUpdateChecks: next });
    setError("");
    try {
      const saved = await saveAutomaticUpdateChecks(next);
      setInfo({ ...previous, automaticUpdateChecks: saved });
    } catch (reason) {
      setInfo(previous);
      setError(errorMessage(reason, t("error.saveUpdates")));
    }
  }

  async function checkNow() {
    setError("");
    try {
      await checkForUpdates();
    } catch (reason) {
      setError(errorMessage(reason, t("error.checkUpdates")));
    }
  }

  async function showData() {
    setError("");
    try {
      await showDataDirectory();
    } catch (reason) {
      setError(errorMessage(reason, t("error.showDataDirectory")));
    }
  }

  return { info, error, changeAutomaticChecks, checkNow, showData };
}
