import { NotePencilIcon, TrashIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { HighlightColor } from "../api";
import { useNoteDraft } from "./useNoteDraft";

const highlightColors: HighlightColor[] = ["yellow", "green", "pink", "purple"];

// Matches MaxHighlightNoteRunes in internal/library.
const maxNoteLength = 10_000;

export type FloatingAnchor = { x: number; top: number; bottom: number; width: number };

// room is how far down from the top of the reader the toolbar needs to fit above the anchor.
export function floatingStyle(anchor: FloatingAnchor, room = 110) {
  const x = anchor.width > 0 ? Math.min(anchor.width - 110, Math.max(110, anchor.x)) : anchor.x;
  return anchor.top < room
    ? { left: `${x}px`, top: `${anchor.bottom + 10}px` }
    : { left: `${x}px`, top: `${anchor.top - 10}px`, transform: "translate(-50%, -100%)" };
}

type ToolbarStyle = ReturnType<typeof floatingStyle>;

export function SelectionHighlightToolbar({
  style,
  busy,
  onPick,
}: {
  style: ToolbarStyle;
  busy: boolean;
  onPick: (color: HighlightColor) => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className="reader-highlight-toolbar glass glass-strong"
      role="toolbar"
      aria-label={t("reader.highlightSelection")}
      tabIndex={-1}
      style={style}
      // Keep the selection while a color is picked.
      onMouseDown={(event) => event.preventDefault()}
    >
      {highlightColors.map((color) => (
        <button
          key={color}
          type="button"
          className={`reader-highlight-swatch is-${color}`}
          aria-label={t("reader.highlightIn", { color: t(`reader.color.${color}`) })}
          disabled={busy}
          onClick={() => onPick(color)}
        />
      ))}
    </div>
  );
}

// Room for a toolbar with a note card or the note editor above it.
const noteRoom = 360;

export function HighlightActionsToolbar({
  anchor,
  color: current,
  note,
  busy,
  onRecolor,
  onSaveNote,
  onRemove,
}: {
  anchor: FloatingAnchor;
  color: HighlightColor;
  note: string;
  busy: boolean;
  onRecolor: (color: HighlightColor) => void;
  onSaveNote: (note: string) => Promise<boolean>;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const noteDraft = useNoteDraft(note, onSaveNote);
  const { draft } = noteDraft;
  const editing = draft !== null;
  const style = floatingStyle(anchor, editing || note ? noteRoom : undefined);
  // Above the highlight the note sits on top, so the toolbar stays next to the text.
  const above = "transform" in style;
  return (
    <div
      className={`reader-highlight-actions is-${current}${above ? " is-above" : ""}`}
      style={style}
    >
      <div
        className="reader-highlight-toolbar glass glass-strong"
        role="toolbar"
        aria-label={t("reader.highlightActions")}
      >
        {highlightColors.map((color) => (
          <button
            key={color}
            type="button"
            className={`reader-highlight-swatch is-${color}`}
            aria-label={t("reader.changeHighlightColor", { color: t(`reader.color.${color}`) })}
            aria-pressed={current === color}
            disabled={busy}
            onClick={() => {
              if (current !== color) {
                onRecolor(color);
              }
            }}
          />
        ))}
        <span className="reader-highlight-divider" aria-hidden="true" />
        <button
          type="button"
          className="reader-highlight-icon-button"
          aria-label={note ? t("reader.editNote") : t("reader.addNote")}
          title={note ? t("reader.editNote") : t("reader.addNote")}
          aria-pressed={editing}
          disabled={busy}
          onClick={() => (draft === null ? noteDraft.open() : void noteDraft.close(draft))}
        >
          <NotePencilIcon size={15} weight={note ? "fill" : "regular"} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="reader-highlight-icon-button reader-highlight-remove"
          aria-label={t("reader.removeHighlight")}
          title={t("reader.removeHighlight")}
          disabled={busy}
          onClick={() => {
            noteDraft.discard();
            onRemove();
          }}
        >
          <TrashIcon size={15} aria-hidden="true" />
        </button>
      </div>
      {draft === null ? (
        note && (
          <p className="reader-highlight-note" aria-label={t("reader.note")}>
            {note}
          </p>
        )
      ) : (
        <HighlightNoteEditor
          draft={draft}
          onChange={noteDraft.change}
          onClose={() => void noteDraft.close(draft)}
        />
      )}
    </div>
  );
}

function HighlightNoteEditor({
  draft,
  onChange,
  onClose,
}: {
  draft: string;
  onChange: (draft: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="reader-highlight-note is-editing">
      <textarea
        aria-label={t("reader.note")}
        placeholder={t("reader.notePlaceholder")}
        value={draft}
        maxLength={maxNoteLength}
        rows={4}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the note was opened to be written.
        autoFocus
        // Continue an existing note from its end.
        onFocus={(event) => {
          const end = event.target.value.length;
          event.target.setSelectionRange(end, end);
        }}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" ||
            (event.key === "Enter" && (event.metaKey || event.ctrlKey))
          ) {
            event.preventDefault();
            onClose();
          }
        }}
      />
      <kbd className="reader-highlight-note-hint" aria-hidden="true">
        ⌘↩
      </kbd>
    </div>
  );
}
