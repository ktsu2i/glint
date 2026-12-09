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
}: {
  note?: string;
  busy?: boolean;
  anchor?: Parameters<typeof HighlightActionsToolbar>[0]["anchor"];
  onSaveNote?: (note: string) => Promise<boolean>;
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
        onRemove={vi.fn()}
      />
    </I18nProvider>,
  );
  return { ...view, onSaveNote };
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

    expect(screen.getByLabelText("Note").textContent).toBe("compare with chapter 3");
    expect(screen.getByRole("button", { name: "Edit note" })).toHaveProperty("title", "Edit note");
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

  it("saves a new note with the save button and closes the editor", async () => {
    const { onSaveNote } = renderActions();

    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Add note" }));
    const editor = screen.getByRole("textbox", { name: "Note" });
    expect(document.activeElement).toBe(editor);
    expect(screen.getByRole("button", { name: "Add note" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    fireEvent.change(editor, { target: { value: "revisit" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSaveNote).toHaveBeenCalledWith("revisit");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull());
  });

  it("saves with Command-Enter and keeps the editor open when saving fails", async () => {
    const onSaveNote = vi.fn(async () => false);
    renderActions({ note: "draft", onSaveNote });

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const editor = screen.getByRole("textbox", { name: "Note" });
    expect(editor).toHaveProperty("value", "draft");
    fireEvent.keyDown(editor, { key: "Enter" });
    expect(onSaveNote).not.toHaveBeenCalled();
    fireEvent.keyDown(editor, { key: "Enter", metaKey: true });
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });

    expect(onSaveNote).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(onSaveNote).toHaveBeenCalledWith("draft"));
    expect(screen.getByRole("textbox", { name: "Note" })).toBeTruthy();
  });

  it("closes the editor without saving on Escape, Cancel, or the note button", () => {
    const { onSaveNote } = renderActions({ note: "kept" });
    const noteButton = screen.getByRole("button", { name: "Edit note" });

    fireEvent.click(noteButton);
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), {
      target: { value: "discarded" },
    });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Note" }), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    expect(screen.getByLabelText("Note").textContent).toBe("kept");

    fireEvent.click(noteButton);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();

    fireEvent.click(noteButton);
    fireEvent.click(noteButton);
    expect(screen.queryByRole("textbox", { name: "Note" })).toBeNull();
    expect(onSaveNote).not.toHaveBeenCalled();
  });

  it("disables saving while busy", () => {
    renderActions({ busy: true });

    expect(screen.getByRole("button", { name: "Add note" })).toHaveProperty("disabled", true);
  });
});
