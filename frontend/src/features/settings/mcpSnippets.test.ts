import { describe, expect, it } from "vite-plus/test";
import { mcpClients, mcpSnippet, shellQuote } from "./mcpSnippets";

const command = { path: "/Applications/Glint.app/Contents/MacOS/Glint", args: ["mcp"] };

describe("mcpSnippet", () => {
  it("builds a Claude Code command", () => {
    expect(mcpSnippet("claudeCode", command)).toBe(
      "claude mcp add --scope user glint -- /Applications/Glint.app/Contents/MacOS/Glint mcp",
    );
  });

  it("builds a Claude Desktop JSON entry", () => {
    expect(JSON.parse(mcpSnippet("claudeDesktop", command))).toEqual({
      mcpServers: { glint: { command: command.path, args: ["mcp"] } },
    });
  });

  it("builds a Codex TOML entry", () => {
    expect(mcpSnippet("codex", command)).toBe(
      [
        "[mcp_servers.glint]",
        'command = "/Applications/Glint.app/Contents/MacOS/Glint"',
        'args = ["mcp"]',
      ].join("\n"),
    );
  });

  it("quotes paths with spaces and quotes", () => {
    const moved = { path: `/Volumes/Shared "Apps"/It's here/Glint`, args: ["mcp"] };
    expect(mcpSnippet("claudeCode", moved)).toBe(
      `claude mcp add --scope user glint -- '/Volumes/Shared "Apps"/It'\\''s here/Glint' mcp`,
    );
    expect(mcpSnippet("codex", moved)).toContain(
      `command = "/Volumes/Shared \\"Apps\\"/It's here/Glint"`,
    );
    expect(JSON.parse(mcpSnippet("claudeDesktop", moved)).mcpServers.glint.command).toBe(
      moved.path,
    );
  });

  it("covers every client", () => {
    expect(mcpClients).toEqual(["claudeCode", "claudeDesktop", "codex"]);
  });
});

describe("shellQuote", () => {
  it("leaves plain words alone", () => {
    expect(shellQuote("/opt/homebrew/bin/glint")).toBe("/opt/homebrew/bin/glint");
  });

  it("quotes words the shell would split or expand", () => {
    expect(shellQuote("a b")).toBe("'a b'");
    expect(shellQuote("$HOME")).toBe("'$HOME'");
    expect(shellQuote("")).toBe("''");
  });
});
