import { useRef, useState } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  ArrowCounterClockwiseIcon,
  BookOpenTextIcon,
  CheckIcon,
  FolderSimplePlusIcon,
  PencilSimpleIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { BookFormat, BookSummary } from "../../shared/api/books";
import type { Collection } from "./api";
import { startBookDrag } from "./bookDrag";
import { readingProgress } from "./librarySort";
import { useProgressLabel } from "./useProgressLabel";
import { shortcutHint } from "../../shared/shortcuts/keymap";
import { useKeymap } from "../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../shared/shortcuts/useShortcutHints";

const MAX_DISPLAY_NAME_LENGTH = 200;
const NO_COLLECTIONS: Collection[] = [];

export function formatBadgeLabel(format: BookFormat | undefined): string {
  return format === "epub" ? "EPUB" : "PDF";
}

type LibraryProps = {
  books: BookSummary[];
  /** Whether the library has books that the current filter hides. */
  filtered?: boolean;
  loading: boolean;
  error: string;
  busyBookId: string;
  opening: boolean;
  onImport: () => Promise<void>;
  onOpen: (book: BookSummary) => Promise<void>;
  onRelink: (book: BookSummary) => Promise<void>;
  onRemove: (book: BookSummary) => Promise<void>;
  onRename: (book: BookSummary, name: string) => Promise<void>;
  collections?: Collection[];
  /** Puts the book in the collection, or takes it out when member is false. */
  onCollectionChange?: (collection: Collection, book: BookSummary, member: boolean) => void;
};

export function Library({
  books,
  filtered = false,
  loading,
  error,
  busyBookId,
  opening,
  onImport,
  onOpen,
  onRelink,
  onRemove,
  onRename,
  collections = NO_COLLECTIONS,
  onCollectionChange,
}: LibraryProps) {
  const { t } = useTranslation();
  const addHint = shortcutHint(useKeymap(), "library.addBook");
  const showHints = useShortcutHintsShown();
  const [editingId, setEditingId] = useState("");
  const [draftName, setDraftName] = useState("");
  // The menu moves focus to the rename field as it closes, and the field selects the old name.
  const inputRef = useRef<HTMLInputElement | null>(null);

  function startEdit(book: BookSummary) {
    setEditingId(book.id);
    setDraftName(book.title);
  }

  function cancelEdit() {
    setEditingId("");
    setDraftName("");
  }

  function commitEdit(book: BookSummary) {
    const next = draftName.trim();
    if (next && next !== book.title) {
      void onRename(book, next);
    }
    cancelEdit();
  }

  const progressLabel = useProgressLabel();

  return (
    <section className="library" aria-labelledby="library-title">
      {error && (
        <div className="library-error" role="alert">
          <WarningCircleIcon size={17} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="library-loading" role="status">
          {t("library.loading")}
        </div>
      ) : filtered && books.length === 0 ? (
        <p className="library-filter-empty" role="status">
          {t("library.noFilterMatches")}
        </p>
      ) : books.length === 0 ? (
        <div className="library-empty">
          <h2>{t("library.emptyTitle")}</h2>
          <p>{t("library.emptyBody")}</p>
          <button
            type="button"
            className="solid-button library-empty-button"
            aria-keyshortcuts={addHint?.aria}
            onClick={() => void onImport()}
            disabled={opening}
          >
            {t("app.addBook")}
            {showHints && addHint && <kbd aria-hidden="true">{addHint.label}</kbd>}
          </button>
        </div>
      ) : (
        <section className="library-shelf" aria-label={t("library.importedBooks")}>
          <div className="book-grid">
            {books.map((book) => {
              const busy = busyBookId === book.id;
              return (
                <ContextMenu.Root key={book.id} disabled={busy}>
                  <ContextMenu.Trigger
                    render={<article />}
                    className={book.available ? "book-card" : "book-card is-missing"}
                    draggable={!busy && editingId !== book.id}
                    onDragStart={(event) => startBookDrag(event, book.id)}
                  >
                    <button
                      type="button"
                      className="book-cover-button"
                      onClick={() => void (book.available ? onOpen(book) : onRelink(book))}
                      disabled={busy}
                      aria-label={
                        book.available
                          ? t("library.openBook", { title: book.title })
                          : t("library.relinkBook", { title: book.title })
                      }
                    >
                      <span className="book-cover">
                        {book.coverUrl ? (
                          // The card is dragged as a whole, not its cover image.
                          // WebKit sometimes misses the repaint after decoding an image
                          // asynchronously, leaving the cover blank until hover; decode
                          // it during paint instead.
                          <img src={book.coverUrl} alt="" draggable={false} decoding="sync" />
                        ) : (
                          <PlaceholderCover book={book} />
                        )}
                        <span className="book-format-badge" aria-hidden="true">
                          {formatBadgeLabel(book.format)}
                        </span>
                        <span className="reading-progress" aria-hidden="true">
                          <span style={{ width: `${readingProgress(book)}%` }} />
                        </span>
                        {!book.available && (
                          <span className="missing-cover-state">
                            <WarningCircleIcon size={21} />
                            {t("library.missingFile")}
                            <small>
                              <ArrowCounterClockwiseIcon
                                size={11}
                                weight="bold"
                                aria-hidden="true"
                              />
                              {busy ? t("library.choosing") : t("library.chooseAgain")}
                            </small>
                          </span>
                        )}
                      </span>
                    </button>
                    <div className="book-card-copy">
                      {editingId === book.id ? (
                        <form
                          className="book-rename-form"
                          onSubmit={(event) => {
                            event.preventDefault();
                            commitEdit(book);
                          }}
                        >
                          <input
                            ref={inputRef}
                            className="book-rename-input"
                            type="text"
                            value={draftName}
                            maxLength={MAX_DISPLAY_NAME_LENGTH}
                            onChange={(event) => setDraftName(event.target.value)}
                            onFocus={(event) => event.currentTarget.select()}
                            onBlur={() => commitEdit(book)}
                            onKeyDown={(event) => {
                              if (event.key === "Escape") {
                                event.preventDefault();
                                cancelEdit();
                              }
                            }}
                            aria-label={t("library.displayName", { title: book.title })}
                          />
                        </form>
                      ) : (
                        <h2 title={book.title}>{book.title}</h2>
                      )}
                      {book.available && (
                        <p className="book-progress-copy">
                          {busy ? t("library.opening") : progressLabel(book)}
                        </p>
                      )}
                    </div>
                  </ContextMenu.Trigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Positioner className="book-menu-positioner">
                      <ContextMenu.Popup
                        className="book-menu glass"
                        aria-label={t("library.bookMenu", { title: book.title })}
                        finalFocus={() => inputRef.current ?? true}
                      >
                        <ContextMenu.Item
                          className="book-menu-item"
                          onClick={() => startEdit(book)}
                        >
                          <PencilSimpleIcon size={14} aria-hidden="true" />
                          {t("library.rename")}
                        </ContextMenu.Item>
                        {collections.length > 0 && (
                          <ContextMenu.SubmenuRoot>
                            <ContextMenu.SubmenuTrigger className="book-menu-item">
                              <FolderSimplePlusIcon size={14} aria-hidden="true" />
                              {t("collections.addTo")}
                            </ContextMenu.SubmenuTrigger>
                            <ContextMenu.Portal>
                              <ContextMenu.Positioner
                                className="book-menu-positioner"
                                alignOffset={-5}
                              >
                                <ContextMenu.Popup className="book-menu glass">
                                  {collections.map((collection) => (
                                    <ContextMenu.CheckboxItem
                                      key={collection.id}
                                      className="book-menu-item"
                                      checked={collection.bookIds.includes(book.id)}
                                      onCheckedChange={(member) =>
                                        onCollectionChange?.(collection, book, member)
                                      }
                                    >
                                      <span className="book-menu-check" aria-hidden="true">
                                        <ContextMenu.CheckboxItemIndicator>
                                          <CheckIcon size={13} weight="bold" />
                                        </ContextMenu.CheckboxItemIndicator>
                                      </span>
                                      {collection.name}
                                    </ContextMenu.CheckboxItem>
                                  ))}
                                </ContextMenu.Popup>
                              </ContextMenu.Positioner>
                            </ContextMenu.Portal>
                          </ContextMenu.SubmenuRoot>
                        )}
                        {!book.available && (
                          <ContextMenu.Item
                            className="book-menu-item"
                            onClick={() => void onRelink(book)}
                          >
                            <ArrowCounterClockwiseIcon size={14} aria-hidden="true" />
                            {t("library.chooseFileAgain")}
                          </ContextMenu.Item>
                        )}
                        <ContextMenu.Separator className="book-menu-separator" />
                        <ContextMenu.Item
                          className="book-menu-item is-danger"
                          onClick={() => void onRemove(book)}
                        >
                          <TrashIcon size={14} aria-hidden="true" />
                          {t("library.removeFromLibrary")}
                        </ContextMenu.Item>
                      </ContextMenu.Popup>
                    </ContextMenu.Positioner>
                  </ContextMenu.Portal>
                </ContextMenu.Root>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}

export function PlaceholderCover({ book }: { book: BookSummary }) {
  return (
    <span className="placeholder-cover" aria-hidden="true">
      <span className="placeholder-kicker">{formatBadgeLabel(book.format)}</span>
      <strong>{book.title}</strong>
      <BookOpenTextIcon size={22} weight="thin" />
    </span>
  );
}
