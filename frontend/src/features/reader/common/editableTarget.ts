// Events from an EPUB section carry elements of another window, so instanceof checks fail on them.
export function isElementLike(target: EventTarget | null): target is Element {
  return target !== null && "tagName" in target && "closest" in target;
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!isElementLike(target)) {
    return false;
  }
  return (
    ("isContentEditable" in target && target.isContentEditable === true) ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}
