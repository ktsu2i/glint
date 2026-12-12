import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { SettingsError, SettingsRow, SettingsSection } from "./controls";
import { mcpClients, mcpSnippet, type McpClient, type McpCommand } from "./mcpSnippets";
import type { Settled } from "../../shared/lib/settle";
import { useCopy, useMcpCommand } from "./useMcpSettings";

export function McpSettingsPanel({ mcpCommand }: { mcpCommand: Promise<Settled<McpCommand>> }) {
  const { t } = useTranslation();
  const { command, error } = useMcpCommand(mcpCommand);
  const { copied, failed, copy } = useCopy<McpClient>();

  const clientLabels: Record<McpClient, [string, string]> = {
    claudeCode: [t("settings.mcpClaudeCode"), t("settings.mcpClaudeCodeHint")],
    claudeDesktop: [t("settings.mcpClaudeDesktop"), t("settings.mcpClaudeDesktopHint")],
    codex: [t("settings.mcpCodex"), t("settings.mcpCodexHint")],
  };

  return (
    <>
      {command ? (
        <SettingsSection title={t("settings.mcp")} note={t("settings.mcpNote")}>
          {mcpClients.map((client) => {
            const [label, hint] = clientLabels[client];
            const snippet = mcpSnippet(client, command);
            const isCopied = copied === client;
            return (
              <div key={client} className="settings-snippet">
                <SettingsRow label={label} description={hint}>
                  <button
                    type="button"
                    className="settings-button"
                    aria-label={t("settings.mcpCopy", { client: label })}
                    onClick={() => void copy(client, snippet)}
                  >
                    {isCopied ? (
                      <CheckIcon size={13} weight="bold" aria-hidden="true" />
                    ) : (
                      <CopyIcon size={13} aria-hidden="true" />
                    )}
                    <span aria-live="polite">
                      {isCopied
                        ? t("settings.mcpCopied")
                        : failed === client
                          ? t("settings.mcpCopyFailed")
                          : t("settings.mcpCopyShort")}
                    </span>
                  </button>
                </SettingsRow>
                <pre aria-label={label}>
                  <code>{snippet}</code>
                </pre>
              </div>
            );
          })}
        </SettingsSection>
      ) : null}
      <SettingsError message={error} />
    </>
  );
}
