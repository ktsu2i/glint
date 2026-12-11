import type { Page } from "@playwright/test";
import { expect, fixture, test } from "./fixtures";
import { bookFrame, importBook, pdfText, restartAndContinue } from "./reader";
import type { GlintApp } from "./glintApp";

const pdf = fixture("generated-reader.pdf");
const epub = fixture("generated-reader.epub");

/** Picks the default layout in the settings window (the same page with #settings). */
async function chooseDefaultLayout(page: Page, layout: "Single page" | "Spread"): Promise<string> {
  const url = new URL(page.url());
  url.hash = "";
  const home = url.href;
  // A hash change alone does not reload the page, so reload to switch screens.
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Reading", exact: true }).click();
  const choice = page.getByRole("button", { name: new RegExp(`^${layout}`) });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-pressed", "true");
  return home;
}

async function backToLibrary(page: Page, home: string): Promise<void> {
  await page.goto(home);
  await page.reload();
}

async function switchLayout(page: Page, layout: "Single page" | "Spread"): Promise<void> {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("button", { name: layout, exact: true }).click();
}

async function expectLayout(page: Page, layout: "Single page" | "Spread"): Promise<void> {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("button", { name: layout, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
}

function pageLayouts(glint: GlintApp): Record<string, unknown>[] {
  return glint.sql(
    "select b.format, r.page_layout from books b join book_reading_states r on r.book_id = b.id order by b.format",
  );
}

test("keeps the page layout a PDF was switched to after a restart", async ({ glint, page }) => {
  await importBook(glint, page, pdf);
  await expect(pdfText(page, 1)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(1);

  await switchLayout(page, "Spread");
  await expect(page.locator(".pdf-canvas")).toHaveCount(2);
  await expect.poll(() => pageLayouts(glint)).toEqual([{ format: "pdf", page_layout: "spread" }]);

  await restartAndContinue(glint, page);

  await expect(pdfText(page, 2)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(2);
});

test("keeps the page layout an EPUB was switched to after a restart", async ({ glint, page }) => {
  await importBook(glint, page, epub);
  await bookFrame(page);
  await expectLayout(page, "Single page");

  await switchLayout(page, "Spread");
  await expect.poll(() => pageLayouts(glint)).toEqual([{ format: "epub", page_layout: "spread" }]);
  expect(
    glint.sql("select count(*) as count from app_settings where key = 'reader.pageLayout'"),
  ).toEqual([{ count: 0 }]);

  await restartAndContinue(glint, page);

  await bookFrame(page);
  await expectLayout(page, "Spread");
});

test("opens PDFs and EPUBs in the default layout chosen in the settings", async ({
  glint,
  page,
}) => {
  const home = await chooseDefaultLayout(page, "Spread");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'reader.pageLayout'"))
    .toEqual([{ value: "spread" }]);

  await backToLibrary(page, home);
  await importBook(glint, page, pdf);
  await expect(pdfText(page, 2)).toBeVisible();
  await expect(page.locator(".pdf-canvas")).toHaveCount(2);

  await page.getByRole("button", { name: "Library", exact: true }).click();
  await importBook(glint, page, epub);
  await bookFrame(page);
  await expectLayout(page, "Spread");
  expect(
    glint.sql("select count(*) as count from book_reading_states where page_layout <> ''"),
  ).toEqual([{ count: 0 }]);
});

test("changing the default overrides the layout of every book", async ({ glint, page }) => {
  await importBook(glint, page, pdf);
  await expect(pdfText(page, 1)).toBeVisible();
  await switchLayout(page, "Spread");
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await importBook(glint, page, epub);
  await bookFrame(page);
  await switchLayout(page, "Spread");
  await expect
    .poll(() => pageLayouts(glint))
    .toEqual([
      { format: "epub", page_layout: "spread" },
      { format: "pdf", page_layout: "spread" },
    ]);

  const home = await chooseDefaultLayout(page, "Spread");
  await expect
    .poll(() => pageLayouts(glint))
    .toEqual([
      { format: "epub", page_layout: "" },
      { format: "pdf", page_layout: "" },
    ]);
  await chooseDefaultLayout(page, "Single page");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'reader.pageLayout'"))
    .toEqual([{ value: "single" }]);

  await backToLibrary(page, home);
  await page.getByRole("button", { name: /^Continue / }).click();
  await bookFrame(page);
  await expectLayout(page, "Single page");
});
