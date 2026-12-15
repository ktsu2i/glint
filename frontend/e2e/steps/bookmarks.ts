import type { Locator, Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { expect, fixture, test } from "../fixtures";
import { chapterFrame, importBook, pdfText, restartAndContinue } from "../reader";

const { Given, When, Then } = createBdd(test);

Given("{string} を取り込んで開いている", async ({ glint, page }, name: string) => {
  await importBook(glint, page, fixture(name));
  if (name.endsWith(".pdf")) {
    await expect(pdfText(page, 1)).toBeVisible();
  }
});

When("{int} ページ目にしおりを付ける", async ({ page }, pageNumber: number) => {
  await goToPdfPage(page, pageNumber);
  await page.getByRole("button", { name: `Save page ${pageNumber}`, exact: true }).click();
  await expect(
    page.getByRole("button", { name: `Remove bookmark from page ${pageNumber}`, exact: true }),
  ).toBeVisible();
});

Then("{int} ページ目のしおりが保存されている", ({ glint }, pageNumber: number) => {
  expect(glint.sql("select page_number, cfi, progress from book_bookmarks")).toEqual([
    { page_number: pageNumber, cfi: "", progress: 0 },
  ]);
});

When("{int} ページ目に戻る", async ({ page }, pageNumber: number) => {
  await goToPdfPage(page, pageNumber);
});

When("しおり一覧から {int} ページ目を開く", async ({ page }, pageNumber: number) => {
  await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
  await page
    .getByRole("button", { name: `Go to bookmarked page ${pageNumber}`, exact: true })
    .click();
});

Then("{int} ページ目が表示されている", async ({ glint, page }, pageNumber: number) => {
  await expect(pageIndicator(page)).toHaveText(new RegExp(`^${pageNumber} / `));
  // The reading position is saved asynchronously; wait for it so a restart that follows keeps it.
  await expect
    .poll(() => glint.sql("select page_number from book_reading_states"))
    .toEqual([{ page_number: pageNumber }]);
});

When("{int} ページ目のしおりを外す", async ({ page }, pageNumber: number) => {
  await page
    .getByRole("button", { name: `Remove bookmark from page ${pageNumber}`, exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: `Save page ${pageNumber}`, exact: true }),
  ).toBeVisible();
});

Given("章 {string} が表示されている", async ({ page }, heading: string) => {
  await chapterFrame(page, heading);
});

When("このページにしおりを付ける", async ({ page }) => {
  await page.getByRole("button", { name: "Bookmark this page", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove the bookmark from this page", exact: true }),
  ).toBeVisible();
});

Then("しおりがページの CFI と本全体での位置つきで保存されている", ({ glint }) => {
  expect(
    glint.sql(
      "select cfi like 'epubcfi(%' as has_cfi, progress >= 0 as has_progress from book_bookmarks",
    ),
  ).toEqual([{ has_cfi: 1, has_progress: 1 }]);
});

When("目次から章 {string} を開く", async ({ page }, heading: string) => {
  await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
  await page.getByRole("button", { name: heading, exact: true }).click();
});

Then(
  "読んでいる位置が {int} 番目のセクションとして保存されている",
  async ({ glint }, section: number) => {
    await expect
      .poll(() => glint.sql("select page_number from book_reading_states"))
      .toEqual([{ page_number: section }]);
  },
);

When("アプリを再起動して続きから読む", async ({ glint, page }) => {
  await restartAndContinue(glint, page);
});

When("しおり一覧から章 {string} のしおりを開く", async ({ page }, heading: string) => {
  await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
  await page.getByRole("button", { name: `Go to the bookmark in ${heading}`, exact: true }).click();
});

When("章 {string} のしおりを外す", async ({ page }, heading: string) => {
  await page
    .getByRole("button", { name: `Remove the bookmark in ${heading}`, exact: true })
    .click();
});

Then("しおりは 1 件も保存されていない", async ({ glint }) => {
  await expect
    .poll(() => glint.sql("select count(*) as count from book_bookmarks"))
    .toEqual([{ count: 0 }]);
});

function pageIndicator(page: Page): Locator {
  return page.getByRole("button", { name: "Go to page", exact: true });
}

/** Jumps to a PDF page by typing it into the page counter. */
async function goToPdfPage(page: Page, pageNumber: number): Promise<void> {
  await pageIndicator(page).click();
  await page.getByRole("textbox", { name: "Page number", exact: true }).fill(String(pageNumber));
  await page.keyboard.press("Enter");
  await expect(pageIndicator(page)).toHaveText(new RegExp(`^${pageNumber} / `));
}
