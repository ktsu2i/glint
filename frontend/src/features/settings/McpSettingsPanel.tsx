import { useTranslation } from "react-i18next";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { mcpClients, mcpSnippet, type McpClient } from "./mcpSnippets";
import { useCopy, useMcpSettings } from "./useMcpSettings";

type AccessOption = "allow" | "deny";
const accessOptions: AccessOption[] = ["allow", "deny"];

export function McpSettingsPanel() {
  const { t } = useTranslation();
  const { enabled, loading, saving, error, command, commandError, changeEnabled } =
    useMcpSettings();
  const { copied, failed, copy } = useCopy<McpClient>();

  const accessCopy: Record<AccessOption, [string, string]> = {
    allow: [t("settings.mcpAllow"), t("settings.mcpAllowDescription")],
    deny: [t("settings.mcpDeny"), t("settings.mcpDenyDescription")],
  };
  const clientLabels: Record<McpClient, [string, string]> = {
    claudeCode: [t("settings.mcpClaudeCode"), t("settings.mcpClaudeCodeHint")],
    claudeDesktop: [t("settings.mcpClaudeDesktop"), t("settings.mcpClaudeDesktopHint")],
    codex: [t("settings.mcpCodex"), t("settings.mcpCodexHint")],
  };

  return (
    <section
      className="settings-panel"
      role="tabpanel"
      id="settings-panel-mcp"
      aria-labelledby="settings-tab-mcp"
    >
      <div className="settings-panel-heading">
        <h2>{t("settings.mcpAccess")}</h2>
        <p>{t("settings.mcpAccessDescription")}</p>
      </div>
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
      <div className="settings-choice-options" role="group" aria-label={t("settings.mcpAccess")}>
        {accessOptions.map((option) => {
          const [label, description] = accessCopy[option];
          const allow = option === "allow";
          const selected = enabled === allow;
          return (
            <button
              key={option}
              type="button"
              className="settings-choice-option"
              aria-pressed={selected}
              disabled={loading || saving}
              onClick={() => void changeEnabled(allow)}
            >
              <span className="settings-check" aria-hidden="true">
                {selected ? <CheckIcon size={11} weight="bold" /> : null}
              </span>
              <span className="settings-option-copy">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="settings-panel-heading">
        <h2>{t("settings.mcpSetup")}</h2>
        <p>{t("settings.mcpSetupDescription")}</p>
      </div>
      {commandError && (
        <p className="settings-error" role="alert">
          {commandError}
        </p>
      )}
      {command && (
        <div className="settings-snippets">
          {mcpClients.map((client) => {
            const [label, hint] = clientLabels[client];
            const snippet = mcpSnippet(client, command);
            const isCopied = copied === client;
            return (
              <div key={client} className="settings-snippet">
                <div className="settings-snippet-header">
                  <span className="settings-option-copy">
                    <strong>{label}</strong>
                    <small>{hint}</small>
                  </span>
                  <button
                    type="button"
                    className="settings-copy"
                    aria-label={t("settings.mcpCopy", { client: label })}
                    onClick={() => void copy(client, snippet)}
                  >
                    {isCopied ? (
                      <CheckIcon size={14} weight="bold" aria-hidden="true" />
                    ) : (
                      <CopyIcon size={14} aria-hidden="true" />
                    )}
                    <span aria-live="polite">
                      {isCopied
                        ? t("settings.mcpCopied")
                        : failed === client
                          ? t("settings.mcpCopyFailed")
                          : t("settings.mcpCopyShort")}
                    </span>
                  </button>
                </div>
                <pre aria-label={label}>
                  <code>{snippet}</code>
                </pre>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
