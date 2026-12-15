import type { Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { pageIndicator } from "./common";

const { When, Then } = createBdd(test);

When("I bookmark page {int}", async ({ page }, pageNumber: number) => {
  await goToPdfPage(page, pageNumber);
  await page.getByRole("button", { name: `Save page ${pageNumber}`, exact: true }).click();
  await expect(
    page.getByRole("button", { name: `Remove bookmark from page ${pageNumber}`, exact: true }),
  ).toBeVisible();
});

Then("a bookmark for page {int} is saved", ({ glint }, pageNumber: number) => {
  expect(glint.sql("select page_number, cfi, progress from book_bookmarks")).toEqual([
    { page_number: pageNumber, cfi: "", progress: 0 },
  ]);
});

When("I go back to page {int}", async ({ page }, pageNumber: number) => {
  await goToPdfPage(page, pageNumber);
});

When("I open page {int} from the bookmark list", async ({ page }, pageNumber: number) => {
  await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
  await page
    .getByRole("button", { name: `Go to bookmarked page ${pageNumber}`, exact: true })
    .click();
});

When("I remove the bookmark from page {int}", async ({ page }, pageNumber: number) => {
  await page
    .getByRole("button", { name: `Remove bookmark from page ${pageNumber}`, exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: `Save page ${pageNumber}`, exact: true }),
  ).toBeVisible();
});

When("I bookmark this page", async ({ page }) => {
  await page.getByRole("button", { name: "Bookmark this page", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Remove the bookmark from this page", exact: true }),
  ).toBeVisible();
});

Then("the bookmark is saved with the page's CFI and its position in the book", ({ glint }) => {
  expect(
    glint.sql(
      "select cfi like 'epubcfi(%' as has_cfi, progress >= 0 as has_progress from book_bookmarks",
    ),
  ).toEqual([{ has_cfi: 1, has_progress: 1 }]);
});

When(
  "I open the bookmark in {string} from the bookmark list",
  async ({ page }, heading: string) => {
    await page.getByRole("button", { name: "Open bookmarks", exact: true }).click();
    await page
      .getByRole("button", { name: `Go to the bookmark in ${heading}`, exact: true })
      .click();
  },
);

When("I remove the bookmark in {string}", async ({ page }, heading: string) => {
  await page
    .getByRole("button", { name: `Remove the bookmark in ${heading}`, exact: true })
    .click();
});

Then("no bookmarks are saved", async ({ glint }) => {
  await expect
    .poll(() => glint.sql("select count(*) as count from book_bookmarks"))
    .toEqual([{ count: 0 }]);
});

/** Jumps to a PDF page by typing it into the page counter. */
async function goToPdfPage(page: Page, pageNumber: number): Promise<void> {
  await pageIndicator(page).click();
  await page.getByRole("textbox", { name: "Page number", exact: true }).fill(String(pageNumber));
  await page.keyboard.press("Enter");
  await expect(pageIndicator(page)).toHaveText(new RegExp(`^${pageNumber} / `));
}
