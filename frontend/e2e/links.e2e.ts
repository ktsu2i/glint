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
