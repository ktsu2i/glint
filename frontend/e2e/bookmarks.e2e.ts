import { expect, fixture, test } from "./fixtures";
import { chapterFrame, importBook, pdfText, restartAndContinue } from "./reader";

test("bookmarks a PDF page, jumps to it from the list, and keeps it after a restart", async ({
  glint,
  page,
}) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 1)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "Save page 2", exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Remove bookmark from page 2", exact: true }),
  ).toBeVisible();
  expect(glint.sql("select page_number, cfi, progress from book_bookmarks")).toEqual([
    { page_number: 2, cfi: "", progress: 0 },
  ]);

  const pageIndicator = page.getByRole("button", { name: "Go to page", exact: true });
  await page.keyboard.press("ArrowLeft");
  await expect(pageIndicator).toHaveText("1 / 3");
  await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
  await page.getByRole("button", { name: "Go to bookmarked page 2", exact: true }).click();
  await expect(pageIndicator).toHaveText("2 / 3");
  // The reading position is saved asynchronously; wait for it before quitting.
  await expect
    .poll(() => glint.sql("select page_number from book_reading_states"))
    .toEqual([{ page_number: 2 }]);

  await restartAndContinue(glint, page);

  await expect(pageIndicator).toHaveText("2 / 3");
  await page
    .getByRole("button", { name: "Remove bookmark from page 2", exact: true })
    .first()
    .click();
  await expect(page.getByRole("button", { name: "Save page 2", exact: true })).toBeVisible();
  expect(glint.sql("select count(*) as count from book_bookmarks")).toEqual([{ count: 0 }]);
});

test("bookmarks an EPUB page by CFI, jumps to it, and keeps it after a restart", async ({
  glint,
  page,
}) => {
  await importBook(glint, page, fixture("generated-reader.epub"));
  await chapterFrame(page, "Chapter 1: Context Budgets");
  await page.getByRole("button", { name: "Bookmark this page", exact: true }).click();

  await expect(
    page.getByRole("button", { name: "Remove the bookmark from this page", exact: true }),
  ).toBeVisible();
  expect(
    glint.sql(
      "select cfi like 'epubcfi(%' as has_cfi, progress >= 0 as has_progress from book_bookmarks",
    ),
  ).toEqual([{ has_cfi: 1, has_progress: 1 }]);

  await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
  await page.getByRole("button", { name: "Chapter 3: Evidence", exact: true }).click();
  await chapterFrame(page, "Chapter 3: Evidence");
  await expect
    .poll(() => glint.sql("select page_number from book_reading_states"))
    .toEqual([{ page_number: 3 }]);

  await restartAndContinue(glint, page);

  await chapterFrame(page, "Chapter 3: Evidence");
  await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
  await page
    .getByRole("button", { name: "Go to the bookmark in Chapter 1: Context Budgets", exact: true })
    .click();
  await chapterFrame(page, "Chapter 1: Context Budgets");
  await page
    .getByRole("button", { name: "Remove the bookmark in Chapter 1: Context Budgets", exact: true })
    .click();
  await expect
    .poll(() => glint.sql("select count(*) as count from book_bookmarks"))
    .toEqual([{ count: 0 }]);
});
