import { expect, fixture, test } from "./fixtures";
import { bookFrame, chapterFrame, importBook, restartAndContinue } from "./reader";

const epub = fixture("generated-reader.epub");

test("imports an EPUB and opens it at the first chapter", async ({ glint, page }) => {
  await importBook(glint, page, epub);

  await chapterFrame(page, "Chapter 1: Context Budgets");
  expect(glint.sql("select title, format, page_count from books")).toEqual([
    { title: "generated-reader", format: "epub", page_count: 3 },
  ]);
  expect(glint.sql("select kind, location from book_segments order by ordinal")).toEqual([
    { kind: "section", location: "spine:0" },
    { kind: "section", location: "spine:1" },
    { kind: "section", location: "spine:2" },
  ]);
});

test("strips active content from the book and never runs it", async ({ glint, page }) => {
  await importBook(glint, page, epub);
  await bookFrame(page);
  await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
  await page.getByRole("button", { name: "Chapter 2: Active Content", exact: true }).click();

  const frame = await chapterFrame(page, "Chapter 2: Active Content");
  const handler = frame.locator("#active-handler");
  await expect(handler).toBeVisible();
  await handler.click();
  await frame.locator("#active-link").click();

  expect(
    await frame.evaluate(() => ({
      scripts: document.querySelectorAll("script").length,
      onclick: document.querySelector("#active-handler")?.getAttribute("onclick") ?? null,
      href: document.querySelector("#active-link")?.getAttribute("href") ?? null,
      ran: [...document.documentElement.attributes]
        .map((attribute) => attribute.name)
        .filter((name) => name.startsWith("data-epub-")),
    })),
  ).toEqual({ scripts: 0, onclick: null, href: null, ran: [] });
});

test("reopens at the saved chapter after a restart", async ({ glint, page }) => {
  await importBook(glint, page, epub);
  await bookFrame(page);
  await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
  await page.getByRole("button", { name: "Chapter 3: Evidence", exact: true }).click();
  await chapterFrame(page, "Chapter 3: Evidence");
  await expect
    .poll(() =>
      glint.sql("select page_number, cfi like 'epubcfi(%' as has_cfi from book_reading_states"),
    )
    .toEqual([{ page_number: 3, has_cfi: 1 }]);

  await restartAndContinue(glint, page);

  await chapterFrame(page, "Chapter 3: Evidence");
});
