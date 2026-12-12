import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { I18nProvider } from "../../../shared/i18n/i18n";
import {
  floatingStyle,
  HighlightActionsToolbar,
  SelectionHighlightToolbar,
} from "./HighlightToolbars";

describe("floatingStyle", () => {
  it("keeps the anchor as it is when the reader has no width", () => {
    expect(floatingStyle({ x: 5, top: 200, bottom: 220, width: 0 }).left).toBe("5px");
  });

  it("keeps the toolbar inside the reader and below an anchor near the top", () => {
    expect(floatingStyle({ x: 5, top: 20, bottom: 40, width: 400 })).toEqual({
      left: "110px",
      top: "50px",
    });
  });
});

describe("SelectionHighlightToolbar", () => {
  it("keeps the selection when it is pressed", () => {
    render(
      <I18nProvider initialLanguage="en">
        <SelectionHighlightToolbar
          style={{ left: "0px", top: "0px" }}
          busy={false}
          onPick={vi.fn()}
        />
      </I18nProvider>,
    );

    const toolbar = screen.getByRole("toolbar", { name: "Highlight the selection" });
    expect(fireEvent.mouseDown(toolbar)).toBe(false);
  });
});

function renderActions({
  note = "",
  busy = false,
  anchor = { x: 0, top: 20, bottom: 40, width: 0 },
  onSaveNote = vi.fn(async () => true),
  onRemove = vi.fn(),
}: {
  note?: string;
  busy?: boolean;
  anchor?: Parameters<typeof HighlightActionsToolbar>[0]["anchor"];
  onSaveNote?: (note: string) => Promise<boolean>;
  onRemove?: () => void;
} = {}) {
  const view = render(
    <I18nProvider initialLanguage="en">
      <HighlightActionsToolbar
        anchor={anchor}
        color="yellow"
        note={note}
        busy={busy}
        onRecolor={vi.fn()}
        onSaveNote={onSaveNote}
        onRemove={onRemove}
      />
    </I18nProvider>,
  );
  return { ...view, onSaveNote, onRemove };
}

describe("HighlightActionsToolbar", () => {
  it("does not recolor a highlight to its own color", () => {
    const onRecolor = vi.fn();
    render(
      <I18nProvider initialLanguage="en">
        <HighlightActionsToolbar
          anchor={{ x: 0, top: 200, bottom: 220, width: 0 }}
          color="yellow"
          note=""
          busy={false}
          onRecolor={onRecolor}
          onSaveNote={vi.fn()}
          onRemove={vi.fn()}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Change to yellow" }));
    expect(onRecolor).not.toHaveBeenCalled();
  });

  it("shows a saved note and offers to edit it", () => {
    const { container } = renderActions({ note: "compare with chapter 3" });

    const field = screen.getByRole("textbox", { name: "Note" });
    expect(field).toHaveProperty("value", "compare with chapter 3");
    expect(document.activeElement).not.toBe(field);
    expect(screen.getByRole("button", { name: "Edit note" })).toHaveProperty("title", "Edit note");
    expect(screen.getByRole("button", { name: "Edit note" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(container.querySelector(".reader-highlight-actions.is-above")).toBeNull();
  });

  it("puts the note above the toolbar when the toolbar sits above the highlight", () => {
    const { container } = renderActions({
      note: "kept",
      anchor: { x: 0, top: 500, bottom: 520, width: 0 },
    });

    expect(container.querySelector(".reader-highlight-actions.is-above")).not.toBeNull();
  });

  it("moves below the highlight when a note would not fit above it", () => {
    const anchor = { x: 0, top: 200, bottom: 220, width: 0 };
    const { container, unmount } = renderActions({ anchor });
    expect(container.querySelector(".reader-highlight-actions.is-above")).not.toBeNull();
    unmount();

    const noted = renderActions({ anchor, note: "kept" });
    expect(noted.container.querySelector(".reader-highlight-actions.is-above")).toBeNull();
    expect(noted.container.querySelector<HTMLElement>(".reader-highlight-actions")?.style.top).toBe(
      "230px",
    );
  });

  it("is written on directly, with no buttons, and saves with Command-Enter", async () => {
    const { onSaveNote } = renderActions();

    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    const editor = screen.getByRole("textbox", { name: "Note" });
    expect(document.activeElement).toBe(editor);
    expect(screen.getByRole("button", { name: "Add note" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(editor.closest(".reader-highlight-note")?.querySelector("button")).toBeNull();
    fireEvent.change(editor, { target: { value: "revisit" } });
    fireEvent.keyDown(editor, { key: "Enter" });
    expect(onSaveNote).not.toHaveBeenCalled();
    fireEvent.keyDown(editor, { key: "Enter", metaKey: true });

    expect(onSaveNote).toHaveBeenCalledWith("revisit");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull());
  });

  it("saves on Escape, Control-Enter, and the note button too", async () => {
    const { onSaveNote } = renderActions({ note: "kept" });
    const noteButton = screen.getByRole("button", { name: "Edit note" });
    const field = screen.getByRole("textbox", { name: "Note" });

    async function editAndClose(close: () => void) {
      fireEvent.click(noteButton);
      expect(noteButton.getAttribute("aria-pressed")).toBe("true");
      fireEvent.change(field, { target: { value: "changed" } });
      close();
      await waitFor(() => expect(noteButton.getAttribute("aria-pressed")).toBe("false"));
      expect(document.activeElement).not.toBe(field);
    }
    await editAndClose(() => fireEvent.keyDown(field, { key: "Escape" }));
    await editAndClose(() => fireEvent.keyDown(field, { key: "Enter", ctrlKey: true }));
    await editAndClose(() => fireEvent.click(noteButton));
    expect(onSaveNote).toHaveBeenCalledTimes(3);
    expect(onSaveNote).toHaveBeenCalledWith("changed");
  });

  it("starts writing where a saved note is clicked", () => {
    renderActions({ note: "kept" });
    const field = screen.getByRole("textbox", { name: "Note" });

    fireEvent.focus(field);

    expect(screen.getByRole("button", { name: "Edit note" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByText("⌘↩")).toBeTruthy();
  });

  it("closes an unchanged note without saving it", async () => {
    const { onSaveNote, unmount } = renderActions({ note: "kept" });
    const noteButton = screen.getByRole("button", { name: "Edit note" });

    fireEvent.click(noteButton);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Note" }), { key: "Escape" });
    await waitFor(() => expect(noteButton.getAttribute("aria-pressed")).toBe("false"));
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveProperty("value", "kept");
    fireEvent.click(noteButton);
    unmount();

    expect(onSaveNote).not.toHaveBeenCalled();
  });

  it("puts the caret at the end of an existing note", () => {
    renderActions({ note: "kept" });

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const editor = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" });
    expect(document.activeElement).toBe(editor);
    expect([editor.selectionStart, editor.selectionEnd]).toEqual([4, 4]);
  });

  it("keeps the editor open when saving fails", async () => {
    const onSaveNote = vi.fn(async () => false);
    renderActions({ note: "kept", onSaveNote });

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const editor = screen.getByRole("textbox", { name: "Note" });
    fireEvent.change(editor, { target: { value: "draft" } });
    fireEvent.keyDown(editor, { key: "Escape" });

    await waitFor(() => expect(onSaveNote).toHaveBeenCalledWith("draft"));
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveProperty("value", "draft");
  });

  it("saves the draft when the toolbar goes away", () => {
    const { onSaveNote, unmount } = renderActions();

    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), {
      target: { value: "half written" },
    });
    unmount();

    expect(onSaveNote).toHaveBeenCalledWith("half written");
  });

  it("drops the draft when the highlight is removed", () => {
    const { onSaveNote, onRemove, unmount } = renderActions();

    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), {
      target: { value: "half written" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove highlight" }));
    expect(onRemove).toHaveBeenCalled();
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    unmount();

    expect(onSaveNote).not.toHaveBeenCalled();
  });

  it("disables saving while busy", () => {
    renderActions({ busy: true });

    expect(screen.getByRole("button", { name: "Add note" })).toHaveProperty("disabled", true);
  });
});
