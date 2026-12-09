import { BookmarkSimpleIcon, NotePencilIcon, XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { HighlightColor } from "../api";

type ListEntry = {
  key: string | number;
  active: boolean;
  goLabel: string;
  removeLabel: string;
  onGo: () => void;
  onRemove: () => void;
};

type ListState = {
  loaded: boolean;
  error: string;
  busy: boolean;
};

export type BookmarkEntry = ListEntry & { title: string; detail: string };

type BookmarkListProps = ListState & {
  entries: BookmarkEntry[];
  emptyMessage: string;
};

export function BookmarkList({ loaded, error, busy, entries, emptyMessage }: BookmarkListProps) {
  const { t } = useTranslation();
  return (
    <div className="reader-sheet-scroll">
      {loaded ? (
        entries.length === 0 ? (
          <p className={`reader-sheet-message${error ? " is-error" : ""}`}>
            {error || emptyMessage}
          </p>
        ) : (
          <ol className="reader-bookmark-list">
            {entries.map((entry) => (
              <li key={entry.key} className={entry.active ? "is-active" : ""}>
                <button
                  type="button"
                  className="reader-bookmark-link"
                  aria-label={entry.goLabel}
                  onClick={entry.onGo}
                >
                  <BookmarkSimpleIcon size={15} weight="fill" aria-hidden="true" />
                  <span>
                    <strong>{entry.title}</strong>
                    <small>{entry.detail}</small>
                  </span>
                </button>
                <RemoveButton label={entry.removeLabel} busy={busy} onRemove={entry.onRemove} />
              </li>
            ))}
          </ol>
        )
      ) : (
        <p className="reader-sheet-message">{t("reader.loadingBookmarks")}</p>
      )}
    </div>
  );
}

export type HighlightEntry = ListEntry & {
  color: HighlightColor;
  place: string;
  text: string;
  note: string;
};

type HighlightListProps = ListState & { entries: HighlightEntry[] };

export function HighlightList({ loaded, error, busy, entries }: HighlightListProps) {
  const { t } = useTranslation();
  return (
    <div className="reader-sheet-scroll">
      {loaded ? (
        entries.length === 0 ? (
          <p className={`reader-sheet-message${error ? " is-error" : ""}`}>
            {error || t("reader.noHighlights")}
          </p>
        ) : (
          <ol className="reader-highlight-list">
            {entries.map((entry) => (
              <li
                key={entry.key}
                className={`is-${entry.color}${entry.active ? " is-active" : ""}`}
              >
                <button
                  type="button"
                  className="reader-highlight-link"
                  aria-label={entry.goLabel}
                  onClick={entry.onGo}
                >
                  <small>{entry.place}</small>
                  <span>{entry.text}</span>
                  {entry.note && (
                    <span className="reader-highlight-list-note">
                      <NotePencilIcon size={12} aria-hidden="true" />
                      <span>{entry.note}</span>
                    </span>
                  )}
                </button>
                <RemoveButton label={entry.removeLabel} busy={busy} onRemove={entry.onRemove} />
              </li>
            ))}
          </ol>
        )
      ) : (
        <p className="reader-sheet-message">{t("reader.loadingHighlights")}</p>
      )}
    </div>
  );
}

function RemoveButton({
  label,
  busy,
  onRemove,
}: {
  label: string;
  busy: boolean;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      className="reader-bookmark-remove"
      aria-label={label}
      disabled={busy}
      onClick={onRemove}
    >
      <XIcon size={12} weight="bold" aria-hidden="true" />
    </button>
  );
}
