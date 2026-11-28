import { expect, fixture, test } from "./fixtures";
import { importBook, pdfText, restartAndContinue } from "./reader";

test("keeps the page layout a PDF was switched to after a restart", async ({ glint, page }) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 1)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(1);

  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("button", { name: "Spread", exact: true }).click();
  await expect(page.locator(".pdf-canvas")).toHaveCount(2);
  await expect
    .poll(() => glint.sql("select page_layout from book_reading_states"))
    .toEqual([{ page_layout: "spread" }]);

  await restartAndContinue(glint, page);

  await expect(pdfText(page, 2)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(2);
});

test("opens a PDF in the default layout chosen in the settings", async ({ glint, page }) => {
  // The settings window is the same page with #settings; a hash change alone does not reload it.
  const home = page.url();
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Reading", exact: true }).click();
  await page.getByRole("button", { name: /^Spread/ }).click();
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'reader.pdfDefaultLayout'"))
    .toEqual([{ value: "spread" }]);

  await page.goto(home);
  await page.reload();
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 2)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(2);
  expect(
    glint.sql("select coalesce(max(page_layout), '') as page_layout from book_reading_states"),
  ).toEqual([{ page_layout: "" }]);
});

test("changing the default in the settings overrides the layout of each book", async ({
  glint,
  page,
}) => {
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 1)).toBeVisible();
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("button", { name: "Spread", exact: true }).click();
  await expect
    .poll(() => glint.sql("select page_layout from book_reading_states"))
    .toEqual([{ page_layout: "spread" }]);

  const home = page.url();
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Reading", exact: true }).click();
  await page.getByRole("button", { name: /^Spread/ }).click();
  await expect(page.getByRole("button", { name: /^Spread/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: /^Single page/ }).click();
  await expect
    .poll(() => glint.sql("select page_layout from book_reading_states"))
    .toEqual([{ page_layout: "" }]);

  await page.goto(home);
  await page.reload();
  await page.getByRole("button", { name: /^Continue / }).click();
  await expect(pdfText(page, 1)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(1);
});
