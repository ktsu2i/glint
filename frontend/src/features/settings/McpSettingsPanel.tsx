import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { SettingsError, SettingsRow, SettingsSection, Toggle } from "./controls";
import { mcpClients, mcpSnippet, type McpClient } from "./mcpSnippets";
import { useCopy, useMcpSettings } from "./useMcpSettings";

export function McpSettingsPanel() {
  const { t } = useTranslation();
  const { enabled, loading, saving, error, command, commandError, changeEnabled } =
    useMcpSettings();
  const { copied, failed, copy } = useCopy<McpClient>();

  const clientLabels: Record<McpClient, [string, string]> = {
    claudeCode: [t("settings.mcpClaudeCode"), t("settings.mcpClaudeCodeHint")],
    claudeDesktop: [t("settings.mcpClaudeDesktop"), t("settings.mcpClaudeDesktopHint")],
    codex: [t("settings.mcpCodex"), t("settings.mcpCodexHint")],
  };

  return (
    <>
      <SettingsSection title={t("settings.mcpAccess")}>
        <SettingsRow label={t("settings.mcpAllow")} description={t("settings.mcpAllowDescription")}>
          <Toggle
            label={t("settings.mcpAllow")}
            checked={enabled}
            disabled={loading || saving}
            onChange={(next) => void changeEnabled(next)}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={error} />

      {command ? (
        <SettingsSection title={t("settings.mcpSetup")} note={t("settings.mcpSetupDescription")}>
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
      <SettingsError message={commandError} />
    </>
  );
}
