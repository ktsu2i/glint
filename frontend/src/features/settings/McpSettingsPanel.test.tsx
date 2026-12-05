import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const backend = vi.hoisted(() => ({
  getMcpSettings: vi.fn(),
  saveMcpSettings: vi.fn(),
  getMcpCommand: vi.fn(),
  copyText: vi.fn(),
}));

vi.mock("./api", () => backend);

import { I18nProvider } from "../../shared/i18n/i18n";
import { McpSettingsPanel as Panel } from "./McpSettingsPanel";

function McpSettingsPanel() {
  return (
    <I18nProvider initialLanguage="en">
      <Panel />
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
  backend.getMcpSettings.mockResolvedValue({ enabled: true });
  backend.saveMcpSettings.mockImplementation(async (enabled: boolean) => ({ enabled }));
  backend.getMcpCommand.mockResolvedValue(command);
  backend.copyText.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

async function accessButtons() {
  const allow = await screen.findByRole("button", { name: /^Allow/ });
  const deny = screen.getByRole("button", { name: /^Don't allow/ });
  await waitFor(() => expect(allow).toHaveProperty("disabled", false));
  return { allow, deny };
}

describe("McpSettingsPanel", () => {
  it("restores and saves the access setting", async () => {
    render(<McpSettingsPanel />);
    const { allow, deny } = await accessButtons();
    expect(allow.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(allow);
    expect(backend.saveMcpSettings).not.toHaveBeenCalled();

    fireEvent.click(deny);
    await waitFor(() => expect(backend.saveMcpSettings).toHaveBeenCalledWith(false));
    await waitFor(() => expect(deny.getAttribute("aria-pressed")).toBe("true"));
  });

  it("starts from a saved denial", async () => {
    backend.getMcpSettings.mockResolvedValue({ enabled: false });
    render(<McpSettingsPanel />);
    const { deny } = await accessButtons();
    await waitFor(() => expect(deny.getAttribute("aria-pressed")).toBe("true"));
  });

  it("rolls back when saving fails", async () => {
    backend.saveMcpSettings.mockRejectedValue(new Error("settings unavailable"));
    render(<McpSettingsPanel />);
    const { allow, deny } = await accessButtons();

    fireEvent.click(deny);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "settings unavailable");
    expect(allow.getAttribute("aria-pressed")).toBe("true");
  });

  it("reports a setting that cannot be loaded", async () => {
    backend.getMcpSettings.mockRejectedValue("nope");
    render(<McpSettingsPanel />);
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Could not load MCP settings.",
    );
  });

  it("shows the setup for each client with the app's path", async () => {
    render(<McpSettingsPanel />);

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
    render(<McpSettingsPanel />);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "no executable");
    expect(screen.queryByLabelText("Codex", { selector: "pre" })).toBeNull();
  });

  it("copies a setting and shows that it was copied for a moment", async () => {
    render(<McpSettingsPanel />);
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
    render(<McpSettingsPanel />);
    const copy = await screen.findByRole("button", { name: "Copy the Claude Desktop setting" });

    await act(async () => {
      fireEvent.click(copy);
    });

    expect(copy.textContent).toBe("Could not copy");
  });

  it("ignores results that arrive after it closes", async () => {
    const settings = deferred<{ enabled: boolean }>();
    const loadedCommand = deferred<typeof command>();
    backend.getMcpSettings.mockReturnValue(settings.promise);
    backend.getMcpCommand.mockReturnValue(loadedCommand.promise);
    const { unmount } = render(<McpSettingsPanel />);
    unmount();

    await act(async () => {
      settings.resolve({ enabled: false });
      loadedCommand.reject(new Error("late"));
    });
    expect(backend.getMcpSettings).toHaveBeenCalled();
  });

  it("ignores a failed load after it closes", async () => {
    const settings = deferred<{ enabled: boolean }>();
    const loadedCommand = deferred<typeof command>();
    backend.getMcpSettings.mockReturnValue(settings.promise);
    backend.getMcpCommand.mockReturnValue(loadedCommand.promise);
    const { unmount } = render(<McpSettingsPanel />);
    unmount();

    await act(async () => {
      settings.reject(new Error("late"));
      loadedCommand.resolve(command);
    });
    expect(backend.getMcpCommand).toHaveBeenCalled();
  });
});
