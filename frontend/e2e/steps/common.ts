import type { Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { expect, fixture, test } from "../fixtures";
import type { GlintApp } from "../glintApp";
import { bookFrame, chapterFrame, importBook, pdfText, restartAndContinue } from "../reader";

const { Given, When, Then } = createBdd(test);

// Opening books

Given("{string} is imported and open", async ({ glint, page }, name: string) => {
  await importBook(glint, page, fixture(name));
  if (name.endsWith(".pdf")) {
    await expect(page.locator(".text-layer span").first()).toBeVisible();
  }
});

When("I go back to the library", async ({ page }) => {
  await page.getByRole("button", { name: "Library", exact: true }).click();
});

When("I continue reading the last book", async ({ page }) => {
  await page.getByRole("button", { name: /^Continue / }).click();
});

// Restarting

When("I restart the app", async ({ glint, page }) => {
  await glint.restart();
  await page.reload();
});

When("I restart the app and continue reading", async ({ glint, page }) => {
  await restartAndContinue(glint, page);
});

// Input

When("I press {string}", async ({ page }, key: string) => {
  await page.keyboard.press(key);
});

When("I click the button {string}", async ({ page }, name: string) => {
  await page.getByRole("button", { name }).click();
});

Then("the text {string} is shown", async ({ page }, text: string) => {
  await expect(page.getByText(text)).toBeVisible();
});

// PDF pages

Then("page {int} is shown", async ({ page }, pageNumber: number) => {
  await expect(pdfText(page, pageNumber)).toBeVisible();
  await expect(pageIndicator(page)).toHaveText(new RegExp(`^${pageNumber} / `));
});

Then("the text of page {int} is shown", async ({ page }, pageNumber: number) => {
  await expect(pdfText(page, pageNumber)).toBeVisible();
});

Then("the reading position is saved as page {int}", async ({ glint }, pageNumber: number) => {
  // The reading position is saved asynchronously; wait for it so a restart that follows keeps it.
  await expect
    .poll(() => glint.sql("select page_number from book_reading_states"))
    .toEqual([{ page_number: pageNumber }]);
});

// EPUB chapters

Then("the EPUB is shown", async ({ page }) => {
  await bookFrame(page);
});

Then("the chapter {string} is shown", async ({ page }, heading: string) => {
  await chapterFrame(page, heading);
});

When(
  "I open the chapter {string} from the table of contents",
  async ({ page }, heading: string) => {
    await bookFrame(page);
    await page.getByRole("button", { name: "Open table of contents", exact: true }).click();
    await page.getByRole("button", { name: heading, exact: true }).click();
  },
);

Then("the reading position is saved as section {int}", async ({ glint }, section: number) => {
  await expect
    .poll(() =>
      glint.sql("select page_number, cfi like 'epubcfi(%' as has_cfi from book_reading_states"),
    )
    .toEqual([{ page_number: section, has_cfi: 1 }]);
});

// Settings

When("I open the settings on the {string} tab", async ({ glint, page }, tab: string) => {
  await openScreen(glint, page, "#settings");
  await page.getByRole("tab", { name: tab, exact: true }).click();
});

When("I leave the settings", async ({ glint, page }) => {
  await openScreen(glint, page, "");
});

Then("the setting {string} is saved as {string}", async ({ glint }, key: string, value: string) => {
  await expect
    .poll(() => glint.sql("select value from app_settings where key = ?", key))
    .toEqual([{ value }]);
});

/** The page counter of the PDF reader, which also jumps to a page. */
export function pageIndicator(page: Page) {
  return page.getByRole("button", { name: "Go to page", exact: true });
}

/**
 * Shows another screen of the same page: the settings window is the page with #settings.
 * A hash change alone does not reload the page, so it reloads to switch screens.
 */
export async function openScreen(glint: GlintApp, page: Page, hash: string): Promise<void> {
  await page.goto(`${glint.url}/${hash}`);
  await page.reload();
}

/** Matches an accessible name that starts with the text. */
export function startsWith(text: string): RegExp {
  return new RegExp(`^${text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}`);
}

/** The sidebar with the library and the collections. */
export function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Library and collections" });
}
