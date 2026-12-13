import { NotePencilIcon, TrashIcon } from "@phosphor-icons/react";
import { useRef, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { HighlightColor } from "../api";
import { useNoteDraft } from "./useNoteDraft";
import { matchesAction, shortcutHint } from "../../../shared/shortcuts/keymap";
import { useKeymap } from "../../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../../shared/shortcuts/useShortcutHints";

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
  const noteField = useRef<HTMLTextAreaElement>(null);

  // A saved note is already on screen, so the note button writes in it from its end; a new note's
  // field appears and focuses itself.
  function startWriting() {
    const field = noteField.current;
    if (field) {
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    } else {
      noteDraft.open();
    }
  }

  async function finishWriting(written: string) {
    if (await noteDraft.close(written)) {
      noteField.current?.blur();
    }
  }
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
          onClick={() => (draft === null ? startWriting() : void finishWriting(draft))}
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
      {(editing || note) && (
        <HighlightNote
          fieldRef={noteField}
          value={draft ?? note}
          editing={editing}
          focusOnMount={!note}
          onFocus={() => {
            if (draft === null) {
              noteDraft.open();
            }
          }}
          onChange={noteDraft.change}
          onClose={(written) => void finishWriting(written)}
        />
      )}
    </div>
  );
}

/**
 * The sticky note. A saved note is shown in the same field it is written in, so a click on it
 * starts writing right there.
 */
function HighlightNote({
  fieldRef,
  value,
  editing,
  focusOnMount,
  onFocus,
  onChange,
  onClose,
}: {
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  editing: boolean;
  focusOnMount: boolean;
  onFocus: () => void;
  onChange: (draft: string) => void;
  onClose: (written: string) => void;
}) {
  const { t } = useTranslation();
  const keymap = useKeymap();
  const saveHint = shortcutHint(keymap, "reader.saveNote");
  const showHints = useShortcutHintsShown();
  return (
    <div className={`reader-highlight-note${editing ? " is-editing" : ""}`}>
      <textarea
        ref={fieldRef}
        aria-label={t("reader.note")}
        placeholder={t("reader.notePlaceholder")}
        value={value}
        maxLength={maxNoteLength}
        rows={4}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- a new note was opened to be written.
        autoFocus={focusOnMount}
        onFocus={onFocus}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (
            event.key === "Escape" ||
            matchesAction(event.nativeEvent, keymap, "reader.saveNote")
          ) {
            event.preventDefault();
            onClose(event.currentTarget.value);
          }
        }}
      />
      {editing && showHints && saveHint && (
        <kbd className="reader-highlight-note-hint" aria-hidden="true">
          {saveHint.label}
        </kbd>
      )}
    </div>
  );
}
