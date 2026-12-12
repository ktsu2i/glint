import { use, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorMessage } from "../../shared/i18n/error";
import { settle, type Settled } from "../../shared/lib/settle";
import { useTimeout } from "../../shared/lib/useTimeout";
import { copyText, getMcpCommand } from "./api";
import type { McpCommand } from "./mcpSnippets";

/** Starts loading the command that runs the MCP server; the panel waits for it. */
export function loadMcpCommand(): Promise<Settled<McpCommand>> {
  return settle(getMcpCommand());
}

export function useMcpCommand(mcpCommand: Promise<Settled<McpCommand>>) {
  const { t } = useTranslation();
  const loaded = use(mcpCommand);
  return loaded.ok
    ? { command: loaded.value, error: "" }
    : { command: null, error: errorMessage(loaded.reason, t("error.loadMcpCommand")) };
}

const copiedFor = 2000;

// useCopy copies text and remembers which item was copied for a moment.
export function useCopy<Key extends string>() {
  const [copied, setCopied] = useState<Key | null>(null);
  const [failed, setFailed] = useState<Key | null>(null);
  const { start, clear } = useTimeout();

  const copy = useCallback(
    async (key: Key, text: string) => {
      clear();
      try {
        await copyText(text);
        setFailed(null);
        setCopied(key);
        start(() => setCopied(null), copiedFor);
      } catch {
        setCopied(null);
        setFailed(key);
      }
    },
    [start, clear],
  );

  return { copied, failed, copy };
}
