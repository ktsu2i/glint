import type { CSSProperties, ReactNode } from "react";
import type { FloatingAnchor } from "./HighlightToolbars";

export const linkPreviewWidth = 420;
// The tallest the card grows; it opens below the link when this does not fit above it.
const linkPreviewRoom = 300;
const edgeMargin = 12;
const linkGap = 8;

/** Where an element sits in the reader, for a card that points at it. */
export function elementAnchor(element: Element, reader: HTMLElement | null): FloatingAnchor | null {
  if (!reader) {
    return null;
  }
  const box = element.getBoundingClientRect();
  const readerBox = reader.getBoundingClientRect();
  return {
    x: box.left + box.width / 2 - readerBox.left,
    top: box.top - readerBox.top,
    bottom: box.bottom - readerBox.top,
    width: readerBox.width,
  };
}

/** Places the card above the link it previews, or below it near the top of the reader. */
export function linkPreviewStyle(anchor: FloatingAnchor): CSSProperties {
  const half = linkPreviewWidth / 2 + edgeMargin;
  const x = anchor.width > 0 ? Math.min(anchor.width - half, Math.max(half, anchor.x)) : anchor.x;
  return anchor.top < linkPreviewRoom
    ? { left: `${x}px`, top: `${anchor.bottom + linkGap}px` }
    : { left: `${x}px`, top: `${anchor.top - linkGap}px`, transform: "translate(-50%, -100%)" };
}

type LinkPreviewProps = {
  anchor: FloatingAnchor;
  label: string;
  goLabel: string;
  onGo: () => void;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  children: ReactNode;
};

/** Shows where a link leads without leaving the page, with a button to go there. */
export function LinkPreview({
  anchor,
  label,
  goLabel,
  onGo,
  onPointerEnter,
  onPointerLeave,
  children,
}: LinkPreviewProps) {
  return (
    <div
      className="reader-link-preview glass glass-strong"
      role="dialog"
      aria-label={label}
      style={{ ...linkPreviewStyle(anchor), width: linkPreviewWidth }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div className="reader-link-preview-body">{children}</div>
      <div className="reader-link-preview-footer">
        <button type="button" className="glass-button" onClick={onGo}>
          {goLabel}
        </button>
      </div>
    </div>
  );
}
