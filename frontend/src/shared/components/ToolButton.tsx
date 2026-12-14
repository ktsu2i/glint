import type { ReactNode } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import "./ToolButton.css";

type ToolButtonProps = {
  label: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
  expanded?: boolean;
  /** The key of the button's action: announced always, shown in the tooltip when `showShortcut`. */
  shortcut?: { label: string; aria: string } | undefined;
  showShortcut?: boolean;
  onClick?: () => void;
};

export function ToolButton({
  label,
  children,
  className = "",
  disabled = false,
  expanded,
  shortcut,
  showShortcut = false,
  onClick,
}: ToolButtonProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        className={`tool-button ${className}`.trim()}
        disabled={disabled}
        aria-expanded={expanded}
        render={
          <button
            type="button"
            aria-label={label}
            aria-keyshortcuts={shortcut?.aria}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner className="tooltip-positioner" sideOffset={7}>
          <Tooltip.Popup className="tooltip-popup tool-button-tooltip">
            {label}
            {showShortcut && shortcut && <kbd>{shortcut.label}</kbd>}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
