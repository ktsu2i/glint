import { use, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../../shared/i18n/error";
import { settle, type Settled } from "../../shared/lib/settle";
import {
  checkForUpdates,
  getAppInfo,
  saveAutomaticUpdateChecks,
  showDataDirectory,
  type AppInfo,
} from "./api";

/** Starts loading the app information; the General settings wait for it. */
export function loadAppInfo(): Promise<Settled<AppInfo>> {
  return settle(getAppInfo());
}

/** The app's version, updates, and data folder for the General settings. */
export function useSystemInfo(appInfo: Promise<Settled<AppInfo>>) {
  const { t } = useTranslation();
  const loaded = use(appInfo);
  const [info, setInfo] = useState(loaded.ok ? loaded.value : null);
  const [error, setError] = useState(() =>
    loaded.ok ? "" : errorMessage(loaded.reason, t("error.loadAppInfo")),
  );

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
