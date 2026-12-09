import { expect, fixture, test } from "./fixtures";
import { chapterFrame, bookFrame, importBook, pdfText } from "./reader";

test("opens a web link on a PDF page in the default browser", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 1)).toBeVisible();

  const link = page.getByRole("link", { name: "https://example.com/glint" });
  await link.click();

  await expect.poll(() => glint.openedUrl()).toBe("https://example.com/glint");
  await expect(page).toHaveURL(`${glint.url}/`);
});

test("opens a web link in an EPUB in the default browser", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.epub"));
  await bookFrame(page);
  await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
  await page.getByRole("button", { name: "Chapter 2: Active Content", exact: true }).click();

  const frame = await chapterFrame(page, "Chapter 2: Active Content");
  await frame.locator("#web-link").click();

  await expect.poll(() => glint.openedUrl()).toBe("https://example.com/glint");
  await expect(page).toHaveURL(`${glint.url}/`);
  expect(page.context().pages()).toHaveLength(1);
});

test("previews a link to another PDF page and goes there", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 1)).toBeVisible();

  await page.getByRole("link", { name: "Go to Page 3" }).hover();
  const preview = page.getByRole("dialog", { name: "Preview of Page 3" });
  await expect(preview.locator("canvas")).toBeVisible();

  await preview.getByRole("button", { name: "Go to Page 3" }).click();
  await expect(pdfText(page, 3)).toBeVisible();
  await expect(preview).toBeHidden();

  await page.getByRole("button", { name: "Back to Page 1" }).click();
  await expect(pdfText(page, 1)).toBeVisible();
});

test("shows an EPUB footnote in place of moving to it", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.epub"));
  await bookFrame(page);
  await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
  await page.getByRole("button", { name: "Chapter 1: Context Budgets", exact: true }).click();

  const frame = await chapterFrame(page, "Chapter 1: Context Budgets");
  await frame.locator("#note-ref").click();

  const note = page.getByRole("dialog", { name: "Footnote" });
  await expect(note).toContainText("A context budget caps how much text one request carries.");
  await expect(frame.locator("#note-ref")).toBeInViewport();

  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
});
