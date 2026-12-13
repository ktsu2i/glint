import { fireEvent, render, screen } from "@testing-library/react";
import { Tooltip } from "@base-ui/react/tooltip";
import { describe, expect, it, vi } from "vite-plus/test";
import { ToolButton } from "./ToolButton";

describe("ToolButton", () => {
  it("renders an enabled button with optional styling and handles clicks", () => {
    const onClick = vi.fn();
    render(
      <Tooltip.Provider>
        <ToolButton label="拡大" className="is-active" onClick={onClick}>
          +
        </ToolButton>
      </Tooltip.Provider>,
    );

    const button = screen.getByRole("button", { name: "拡大" });
    expect(button.className).toBe("tool-button is-active");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("announces its key and shows it in the tooltip only when asked", async () => {
    const shortcut = { label: "⇧⌘T", aria: "Meta+Shift+T" };
    const { rerender } = render(
      <Tooltip.Provider delay={0}>
        <ToolButton label="目次を開く" shortcut={shortcut} showShortcut>
          ≡
        </ToolButton>
      </Tooltip.Provider>,
    );
    const button = screen.getByRole("button", { name: "目次を開く" });
    expect(button.getAttribute("aria-keyshortcuts")).toBe("Meta+Shift+T");
    fireEvent.focus(button);
    expect((await screen.findByText("⇧⌘T")).tagName).toBe("KBD");

    rerender(
      <Tooltip.Provider delay={0}>
        <ToolButton label="目次を開く" shortcut={shortcut}>
          ≡
        </ToolButton>
      </Tooltip.Provider>,
    );
    expect(screen.queryByText("⇧⌘T")).toBeNull();
    expect(button.getAttribute("aria-keyshortcuts")).toBe("Meta+Shift+T");
  });

  it("applies default props and prevents disabled clicks", () => {
    const onClick = vi.fn();
    render(
      <Tooltip.Provider>
        <ToolButton label="縮小" disabled onClick={onClick}>
          −
        </ToolButton>
      </Tooltip.Provider>,
    );

    const button = screen.getByRole("button", { name: "縮小" });
    expect(button.className).toBe("tool-button");
    expect((button as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
