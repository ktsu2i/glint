export type McpCommand = {
  path: string;
  args: string[];
};

export type McpClient = "claudeCode" | "claudeDesktop" | "codex";

export const mcpClients: McpClient[] = ["claudeCode", "claudeDesktop", "codex"];

const serverName = "glint";

// shellQuote leaves plain words alone and wraps anything else in single quotes.
export function shellQuote(value: string): string {
  if (/^[\w@%+=:,./-]+$/.test(value)) {
    return value;
  }
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

export function mcpSnippet(client: McpClient, command: McpCommand): string {
  switch (client) {
    case "claudeCode":
      return `claude mcp add --scope user ${serverName} -- ${[command.path, ...command.args].map((part) => shellQuote(part)).join(" ")}`;
    case "claudeDesktop":
      return JSON.stringify(
        { mcpServers: { [serverName]: { command: command.path, args: command.args } } },
        null,
        2,
      );
    case "codex":
      // JSON string escapes are valid TOML basic strings.
      return [
        `[mcp_servers.${serverName}]`,
        `command = ${JSON.stringify(command.path)}`,
        `args = [${command.args.map((arg) => JSON.stringify(arg)).join(", ")}]`,
      ].join("\n");
  }
}
