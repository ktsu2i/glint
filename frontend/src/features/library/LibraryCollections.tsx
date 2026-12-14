import { useRef, useState, type DragEvent, type Ref } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import { Tooltip } from "@base-ui/react/tooltip";
import { PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { BookSummary } from "../../shared/api/books";
import type { Collection } from "./api";
import { carriesBook, draggedBookId } from "./bookDrag";
import { collectionShelf, shelfBooks, type LibraryShelf } from "./libraryFilter";
import { shortcutHint } from "../../shared/shortcuts/keymap";
import { useKeymap } from "../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../shared/shortcuts/useShortcutHints";

const MAX_COLLECTION_NAME_LENGTH = 100;

type CollectionNameFieldProps = {
  ref?: Ref<HTMLInputElement>;
  label: string;
  initialName: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
};

function CollectionNameField({
  ref,
  label,
  initialName,
  onCommit,
  onCancel,
}: CollectionNameFieldProps) {
  const [name, setName] = useState(initialName);

  function finish(commit: boolean) {
    const trimmed = name.trim();
    if (commit && trimmed && trimmed !== initialName) {
      onCommit(trimmed);
    } else {
      onCancel();
    }
  }

  return (
    <form
      className="library-collection-form"
      onSubmit={(event) => {
        event.preventDefault();
        finish(true);
      }}
    >
      <input
        ref={ref}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the person asked to name a collection.
        autoFocus
        className="library-collection-input"
        type="text"
        value={name}
        maxLength={MAX_COLLECTION_NAME_LENGTH}
        aria-label={label}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setName(event.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
          }
        }}
      />
    </form>
  );
}

type LibraryCollectionsProps = {
  books: BookSummary[];
  collections: Collection[];
  shelf: LibraryShelf;
  /** Whether the field for a new collection's name is shown. */
  creating: boolean;
  onCreatingChange: (creating: boolean) => void;
  onShelfChange: (shelf: LibraryShelf) => void;
  onCreate: (name: string) => Promise<boolean>;
  onRename: (id: number, name: string) => Promise<boolean>;
  onRemove: (id: number) => Promise<boolean>;
  onAddBook: (id: number, bookId: string) => Promise<boolean>;
};

export function LibraryCollections({
  books,
  collections,
  shelf,
  creating,
  onCreatingChange: setCreating,
  onShelfChange,
  onCreate,
  onRename,
  onRemove,
  onAddBook,
}: LibraryCollectionsProps) {
  const { t } = useTranslation();
  const createHint = shortcutHint(useKeymap(), "library.newCollection");
  const showHints = useShortcutHintsShown();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [dropTargetId, setDropTargetId] = useState<number | null>(null);
  // The rename field takes the focus the closing menu would give back.
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  function dragOver(event: DragEvent, id: number) {
    if (!carriesBook(event)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropTargetId(id);
  }

  function dragLeave(event: DragEvent<HTMLElement>) {
    // Moving onto the item's own label or count is not leaving it.
    if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    setDropTargetId(null);
  }

  function drop(event: DragEvent, id: number) {
    setDropTargetId(null);
    const bookId = draggedBookId(event);
    if (!bookId) {
      return;
    }
    event.preventDefault();
    void onAddBook(id, bookId);
  }

  return (
    <div className="library-sidebar-group" role="group" aria-labelledby="library-shelf-collections">
      <div className="library-sidebar-heading">
        <h2 id="library-shelf-collections" className="library-sidebar-label">
          {t("collections.heading")}
        </h2>
        <Tooltip.Root>
          <Tooltip.Trigger
            className="library-sidebar-add"
            render={
              <button
                type="button"
                aria-label={t("collections.create")}
                aria-keyshortcuts={createHint?.aria}
                onClick={() => setCreating(true)}
              />
            }
          >
            <PlusIcon size={13} weight="bold" aria-hidden="true" />
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner className="tooltip-positioner" side="bottom" sideOffset={6}>
              <Tooltip.Popup className="tooltip-popup library-sidebar-tooltip">
                {t("collections.create")}
                {showHints && createHint && <kbd>{createHint.label}</kbd>}
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      </div>

      {collections.map((collection) => {
        if (editingId === collection.id) {
          return (
            <CollectionNameField
              key={collection.id}
              ref={renameInputRef}
              label={t("collections.renameInput", { name: collection.name })}
              initialName={collection.name}
              onCommit={(name) => {
                setEditingId(null);
                void onRename(collection.id, name);
              }}
              onCancel={() => setEditingId(null)}
            />
          );
        }
        const value = collectionShelf(collection.id);
        const count = shelfBooks(books, value, collections).length;
        return (
          <ContextMenu.Root key={collection.id}>
            <ContextMenu.Trigger
              render={
                <button
                  type="button"
                  aria-label={t("library.itemLabel", { label: collection.name, count })}
                />
              }
              className="library-sidebar-item"
              data-shelf="collection"
              data-drop-target={dropTargetId === collection.id ? "" : undefined}
              aria-pressed={shelf === value}
              onClick={() => onShelfChange(value)}
              onDragEnter={(event) => dragOver(event, collection.id)}
              onDragOver={(event) => dragOver(event, collection.id)}
              onDragLeave={dragLeave}
              onDrop={(event) => drop(event, collection.id)}
            >
              <span className="library-sidebar-dot" aria-hidden="true" />
              <span className="library-sidebar-item-label">{collection.name}</span>
              <span className="library-sidebar-count" aria-hidden="true">
                {count}
              </span>
            </ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Positioner className="book-menu-positioner">
                <ContextMenu.Popup
                  className="book-menu glass"
                  aria-label={t("collections.menu", { name: collection.name })}
                  finalFocus={() => renameInputRef.current ?? true}
                >
                  <ContextMenu.Item
                    className="book-menu-item"
                    onClick={() => setEditingId(collection.id)}
                  >
                    <PencilSimpleIcon size={14} aria-hidden="true" />
                    {t("collections.rename")}
                  </ContextMenu.Item>
                  <ContextMenu.Separator className="book-menu-separator" />
                  <ContextMenu.Item
                    className="book-menu-item is-danger"
                    onClick={() => void onRemove(collection.id)}
                  >
                    <TrashIcon size={14} aria-hidden="true" />
                    {t("collections.delete")}
                  </ContextMenu.Item>
                </ContextMenu.Popup>
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        );
      })}

      {creating && (
        <CollectionNameField
          label={t("collections.nameInput")}
          initialName=""
          onCommit={(name) => {
            setCreating(false);
            void onCreate(name);
          }}
          onCancel={() => setCreating(false)}
        />
      )}

      {collections.length === 0 && !creating && (
        <p className="library-sidebar-hint">{t("collections.empty")}</p>
      )}
    </div>
  );
}
