import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getMcpCommand: vi.fn(),
  copyText: vi.fn(),
}));

vi.mock("./api", () => backend);

import { Suspense, useState } from "react";
import { I18nProvider } from "../../shared/i18n/i18n";
import { McpSettingsPanel as Panel } from "./McpSettingsPanel";
import { loadMcpCommand } from "./useMcpSettings";

function McpSettingsPanel() {
  const [mcpCommand] = useState(loadMcpCommand);
  return (
    <I18nProvider initialLanguage="en">
      <Suspense fallback={null}>
        <Panel mcpCommand={mcpCommand} />
      </Suspense>
    </I18nProvider>
  );
}

type Settle<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function deferred<T>(): Settle<T> {
  let settle!: Omit<Settle<T>, "promise">;
  const promise = new Promise<T>((resolve, reject) => {
    settle = { resolve, reject };
  });
  return { promise, ...settle };
}

const command = { path: "/Applications/Glint.app/Contents/MacOS/Glint", args: ["mcp"] };

beforeEach(() => {
  vi.clearAllMocks();
  backend.getMcpCommand.mockResolvedValue(command);
  backend.copyText.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("McpSettingsPanel", () => {
  it("shows the setup for each client with the app's path", async () => {
    await act(async () => {
      render(<McpSettingsPanel />);
    });
    expect(await screen.findByRole("heading", { name: "MCP", level: 2 })).toBeTruthy();

    const claudeCode = await screen.findByLabelText("Claude Code", { selector: "pre" });
    expect(claudeCode.textContent).toBe(
      "claude mcp add --scope user glint -- /Applications/Glint.app/Contents/MacOS/Glint mcp",
    );
    expect(screen.getByLabelText("Claude Desktop", { selector: "pre" }).textContent).toContain(
      '"command": "/Applications/Glint.app/Contents/MacOS/Glint"',
    );
    expect(screen.getByLabelText("Codex", { selector: "pre" }).textContent).toContain(
      "[mcp_servers.glint]",
    );
  });

  it("reports when the app's path cannot be found", async () => {
    backend.getMcpCommand.mockRejectedValue(new Error("no executable"));
    await act(async () => {
      render(<McpSettingsPanel />);
    });
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "no executable");
    expect(screen.queryByLabelText("Codex", { selector: "pre" })).toBeNull();
  });

  it("copies a setting and shows that it was copied for a moment", async () => {
    await act(async () => {
      render(<McpSettingsPanel />);
    });
    const copy = await screen.findByRole("button", { name: "Copy the Codex setting" });
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copy);
    });

    expect(backend.copyText).toHaveBeenCalledWith(
      [
        "[mcp_servers.glint]",
        'command = "/Applications/Glint.app/Contents/MacOS/Glint"',
        'args = ["mcp"]',
      ].join("\n"),
    );
    expect(copy.textContent).toBe("Copied");
    expect(screen.getByRole("button", { name: "Copy the Claude Code setting" }).textContent).toBe(
      "Copy",
    );

    await act(async () => {
      fireEvent.click(copy);
    });
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copy.textContent).toBe("Copied");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copy.textContent).toBe("Copy");
  });

  it("says when copying fails", async () => {
    backend.copyText.mockRejectedValue(new Error("clipboard unavailable"));
    await act(async () => {
      render(<McpSettingsPanel />);
    });
    const copy = await screen.findByRole("button", { name: "Copy the Claude Desktop setting" });

    await act(async () => {
      fireEvent.click(copy);
    });

    expect(copy.textContent).toBe("Could not copy");
  });

  it("ignores results that arrive after it closes", async () => {
    const loaded = deferred<typeof command>();
    backend.getMcpCommand.mockReturnValue(loaded.promise);
    const { unmount } = render(<McpSettingsPanel />);
    unmount();

    await act(async () => {
      loaded.resolve(command);
    });
    expect(backend.getMcpCommand).toHaveBeenCalled();
  });

  it("ignores a failed load after it closes", async () => {
    const loaded = deferred<typeof command>();
    backend.getMcpCommand.mockReturnValue(loaded.promise);
    const { unmount } = render(<McpSettingsPanel />);
    unmount();

    await act(async () => {
      loaded.reject(new Error("late"));
    });
    expect(backend.getMcpCommand).toHaveBeenCalled();
  });
});
