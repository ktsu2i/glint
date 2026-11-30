import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../../shared/i18n/error";
import { copyText, getMcpCommand, getMcpSettings, saveMcpSettings } from "./api";
import type { McpCommand } from "./mcpSnippets";

export function useMcpSettings() {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [command, setCommand] = useState<McpCommand | null>(null);
  const [commandError, setCommandError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const loaded = await getMcpSettings();
        if (active) setEnabled(loaded.enabled);
      } catch (reason) {
        if (active) setError(errorMessage(reason, t("error.loadMcp")));
      } finally {
        if (active) setLoading(false);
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
        const loaded = await getMcpCommand();
        if (active) setCommand(loaded);
      } catch (reason) {
        if (active) setCommandError(errorMessage(reason, t("error.loadMcpCommand")));
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [t]);

  async function changeEnabled(next: boolean) {
    if (next === enabled) return;
    const previous = enabled;
    setEnabled(next);
    setError("");
    setSaving(true);
    try {
      const saved = await saveMcpSettings(next);
      setEnabled(saved.enabled);
    } catch (reason) {
      setEnabled(previous);
      setError(errorMessage(reason, t("error.saveMcp")));
    } finally {
      setSaving(false);
    }
  }

  return { enabled, loading, saving, error, command, commandError, changeEnabled };
}

const copiedFor = 2000;

// useCopy copies text and remembers which item was copied for a moment.
export function useCopy<Key extends string>() {
  const [copied, setCopied] = useState<Key | null>(null);
  const [failed, setFailed] = useState<Key | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(async (key: Key, text: string) => {
    clearTimeout(timer.current);
    try {
      await copyText(text);
      setFailed(null);
      setCopied(key);
      timer.current = setTimeout(() => setCopied(null), copiedFor);
    } catch {
      setCopied(null);
      setFailed(key);
    }
  }, []);

  return { copied, failed, copy };
}
