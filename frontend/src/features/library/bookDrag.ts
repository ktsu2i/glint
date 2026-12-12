import type { DragEvent } from "react";

// A book dragged from the shelf carries its ID under this type, so drop
// targets can tell it apart from files or text dragged in from elsewhere.
const BOOK_DRAG_TYPE = "application/x-glint-book";

export function startBookDrag(event: DragEvent, bookId: string) {
  event.dataTransfer.setData(BOOK_DRAG_TYPE, bookId);
  event.dataTransfer.effectAllowed = "copy";
}

export function carriesBook(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes(BOOK_DRAG_TYPE);
}

export function draggedBookId(event: DragEvent): string {
  return event.dataTransfer.getData(BOOK_DRAG_TYPE);
}
