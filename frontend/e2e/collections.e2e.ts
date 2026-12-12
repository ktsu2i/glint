import { expect, fixture, test } from "./fixtures";

test("groups books in a collection by dragging, keeps it after a restart, and deletes it", async ({
  glint,
  page,
}) => {
  await glint.answerOpenFile(fixture("generated-reader.pdf"), fixture("generated-reader.epub"));
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();
  await expect(page.locator("article")).toHaveCount(2);

  const filters = page.getByRole("navigation", { name: "Library and collections" });
  await filters.getByRole("button", { name: "New Collection", exact: true }).click();
  await page.getByRole("textbox", { name: "Collection name", exact: true }).fill("Work");
  await page.keyboard.press("Enter");
  const work = filters.getByRole("button", { name: "Work (0)", exact: true });
  await expect(work).toBeVisible();

  // Drag the PDF's card onto the collection with the mouse.
  const pdfCard = page.locator("article").filter({ has: page.getByText("PDF", { exact: true }) });
  await pdfCard.dragTo(work);
  await expect(filters.getByRole("button", { name: "Work (1)", exact: true })).toBeVisible();
  expect(
    glint.sql(
      "select c.name, b.format from collection_books cb join collections c on c.id = cb.collection_id join books b on b.id = cb.book_id",
    ),
  ).toEqual([{ name: "Work", format: "pdf" }]);

  // The other book goes in from its menu.
  const epubCard = page.locator("article").filter({ has: page.getByText("EPUB", { exact: true }) });
  await epubCard.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Add to Collection", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Work", exact: true }).click();
  // A checkbox item keeps the menu open, and the open menu hides the rest of the page.
  await expect(page.getByRole("menuitemcheckbox", { name: "Work", checked: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(filters.getByRole("button", { name: "Work (2)", exact: true })).toBeVisible();

  await glint.restart();
  await page.reload();
  await filters.getByRole("button", { name: "Work (2)", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Work");
  await expect(page.locator("article")).toHaveCount(2);

  await filters.getByRole("button", { name: "Work (2)", exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
  await page.getByRole("textbox", { name: "New name for Work", exact: true }).fill("Projects");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects");

  await glint.answerConfirm("accept");
  await filters
    .getByRole("button", { name: "Projects (2)", exact: true })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete Collection", exact: true }).click();
  await expect(filters.getByRole("button", { name: /^Projects/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All Books");
  await expect(page.locator("article")).toHaveCount(2);
  expect(glint.sql("select count(*) as count from collections")).toEqual([{ count: 0 }]);
  expect(glint.sql("select count(*) as count from collection_books")).toEqual([{ count: 0 }]);
});
