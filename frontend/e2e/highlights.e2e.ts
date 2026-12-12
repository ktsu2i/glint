import { expect, fixture, test } from "./fixtures";
import {
  chapterFrame,
  importBook,
  mouseClick,
  pdfText,
  restartAndContinue,
  selectText,
} from "./reader";

test("highlights PDF text, changes its color, and keeps it after a restart", async ({
  glint,
  page,
}) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await selectText(page, pdfText(page, 1));
  await page.getByRole("button", { name: "Highlight in yellow", exact: true }).click();

  await expect(page.locator(".highlight-mark.is-yellow").first()).toBeVisible();
  expect(
    glint.sql(
      "select page_number, color, text <> '' as has_text, cfi, rects <> '[]' as has_rects from book_highlights",
    ),
  ).toEqual([{ page_number: 1, color: "yellow", has_text: 1, cfi: "", has_rects: 1 }]);

  await mouseClick(page, page.locator(".highlight-mark.is-yellow").first());
  await page.getByRole("button", { name: "Change to pink", exact: true }).click();
  await expect(page.locator(".highlight-mark.is-pink").first()).toBeVisible();
  expect(glint.sql("select color from book_highlights")).toEqual([{ color: "pink" }]);

  await restartAndContinue(glint, page);

  await expect(page.locator(".highlight-mark.is-pink").first()).toBeVisible();
  await page.getByRole("button", { name: "Open highlights", exact: true }).click();
  await page.getByRole("button", { name: "Remove the highlight on page 1", exact: true }).click();
  await expect(page.locator(".highlight-mark")).toHaveCount(0);
  expect(glint.sql("select count(*) as count from book_highlights")).toEqual([{ count: 0 }]);
});

test("writes a note on a PDF highlight and keeps it after a restart", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await selectText(page, pdfText(page, 1));
  await page.getByRole("button", { name: "Highlight in yellow", exact: true }).click();
  await mouseClick(page, page.locator(".highlight-mark.is-yellow").first());

  await page.getByRole("button", { name: "Add note", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Note", exact: true });
  await expect(editor).toBeFocused();
  await editor.fill("  Compare with page 2.\nRevisit later.  ");
  await editor.press("Meta+Enter");

  await expect(editor).not.toBeFocused();
  await expect(editor).toHaveValue("Compare with page 2.\nRevisit later.");
  expect(glint.sql("select note from book_highlights")).toEqual([
    { note: "Compare with page 2.\nRevisit later." },
  ]);

  await restartAndContinue(glint, page);

  await page.getByRole("button", { name: "Open highlights", exact: true }).click();
  await expect(page.locator(".reader-highlight-list-note")).toContainText("Compare with page 2.");
  await mouseClick(page, page.locator(".highlight-mark.is-yellow").first());
  // A saved note is written in where it is clicked.
  await page.getByRole("textbox", { name: "Note", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit note", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Note", exact: true }).press("Escape");

  await expect(page.getByRole("button", { name: "Add note", exact: true })).toBeVisible();
  expect(glint.sql("select note from book_highlights")).toEqual([{ note: "" }]);
});

test("keeps a half-written note when a click on the page closes it", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await selectText(page, pdfText(page, 1));
  await page.getByRole("button", { name: "Highlight in yellow", exact: true }).click();
  await mouseClick(page, page.locator(".highlight-mark.is-yellow").first());

  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Half written");
  await mouseClick(page, page.locator(".pdf-page[data-page='1']"));

  await expect(page.getByRole("toolbar", { name: "Highlight", exact: true })).toHaveCount(0);
  await expect
    .poll(() => glint.sql("select note from book_highlights"))
    .toEqual([{ note: "Half written" }]);
});

test("highlights EPUB text by CFI and keeps it after a restart", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.epub"));
  const frame = await chapterFrame(page, "Chapter 1: Context Budgets");
  await selectText(
    page,
    frame.getByRole("heading", { name: "Chapter 1: Context Budgets", exact: true }),
  );
  await page.getByRole("button", { name: "Highlight in green", exact: true }).click();

  await expect
    .poll(() =>
      glint.sql(
        "select color, text <> '' as has_text, cfi like 'epubcfi(%' as has_cfi, rects from book_highlights",
      ),
    )
    .toEqual([{ color: "green", has_text: 1, has_cfi: 1, rects: "[]" }]);

  await restartAndContinue(glint, page);

  await chapterFrame(page, "Chapter 1: Context Budgets");
  await page.getByRole("button", { name: "Open highlights", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Remove the highlight in Chapter 1: Context Budgets",
      exact: true,
    })
    .click();
  await expect
    .poll(() => glint.sql("select count(*) as count from book_highlights"))
    .toEqual([{ count: 0 }]);
});
