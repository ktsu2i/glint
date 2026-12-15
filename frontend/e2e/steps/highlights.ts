import type { Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { chapterFrame, mouseClick, pdfText, selectText } from "../reader";

const { Given, When, Then } = createBdd(test);

Given(
  "I highlight text on page {int} in {word}",
  async ({ page }, pageNumber: number, color: string) => {
    await selectText(page, pdfText(page, pageNumber));
    await page.getByRole("button", { name: `Highlight in ${color}`, exact: true }).click();
  },
);

When(
  "I highlight the heading {string} in {word}",
  async ({ page }, heading: string, color: string) => {
    const frame = await chapterFrame(page, heading);
    await selectText(page, frame.getByRole("heading", { name: heading, exact: true }));
    await page.getByRole("button", { name: `Highlight in ${color}`, exact: true }).click();
  },
);

Then("a {word} highlight is shown", async ({ page }, color: string) => {
  await expect(mark(page, color)).toBeVisible();
});

Then("no highlights are shown", async ({ page }) => {
  await expect(page.locator(".highlight-mark")).toHaveCount(0);
});

Then(
  "a {word} highlight on page {int} is saved with its text and rectangles",
  ({ glint }, color: string, pageNumber: number) => {
    expect(
      glint.sql(
        "select page_number, color, text <> '' as has_text, cfi, rects <> '[]' as has_rects from book_highlights",
      ),
    ).toEqual([{ page_number: pageNumber, color, has_text: 1, cfi: "", has_rects: 1 }]);
  },
);

Then("a {word} highlight is saved with its text and CFI", async ({ glint }, color: string) => {
  await expect
    .poll(() =>
      glint.sql(
        "select color, text <> '' as has_text, cfi like 'epubcfi(%' as has_cfi, rects from book_highlights",
      ),
    )
    .toEqual([{ color, has_text: 1, has_cfi: 1, rects: "[]" }]);
});

When(
  "I change the {word} highlight to {word}",
  async ({ page }, color: string, newColor: string) => {
    await mouseClick(page, mark(page, color));
    await page.getByRole("button", { name: `Change to ${newColor}`, exact: true }).click();
  },
);

Then("the saved highlight is {word}", ({ glint }, color: string) => {
  expect(glint.sql("select color from book_highlights")).toEqual([{ color }]);
});

When("I open the {word} highlight", async ({ page }, color: string) => {
  await mouseClick(page, mark(page, color));
});

When("I open the highlight list", async ({ page }) => {
  await page.getByRole("button", { name: "Open highlights", exact: true }).click();
});

When(
  "I remove the highlight on page {int} from the highlight list",
  async ({ page }, pageNumber: number) => {
    await page.getByRole("button", { name: "Open highlights", exact: true }).click();
    await page
      .getByRole("button", { name: `Remove the highlight on page ${pageNumber}`, exact: true })
      .click();
  },
);

When(
  "I remove the highlight in {string} from the highlight list",
  async ({ page }, heading: string) => {
    await page.getByRole("button", { name: "Open highlights", exact: true }).click();
    await page
      .getByRole("button", { name: `Remove the highlight in ${heading}`, exact: true })
      .click();
  },
);

Then("no highlights are saved", async ({ glint }) => {
  await expect
    .poll(() => glint.sql("select count(*) as count from book_highlights"))
    .toEqual([{ count: 0 }]);
});

When("I write the note {string} and save it with Command-Enter", async ({ page }, note: string) => {
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await expect(noteEditor(page)).toBeFocused();
  await noteEditor(page).fill(lines(note));
  await noteEditor(page).press("Meta+Enter");
});

When("I start the note {string}", async ({ page }, note: string) => {
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await noteEditor(page).fill(lines(note));
});

Then("the note editor shows {string} and is no longer focused", async ({ page }, note: string) => {
  await expect(noteEditor(page)).not.toBeFocused();
  await expect(noteEditor(page)).toHaveValue(lines(note));
});

Then("the saved note is {string}", async ({ glint }, note: string) => {
  await expect
    .poll(() => glint.sql("select note from book_highlights"))
    .toEqual([{ note: lines(note) }]);
});

Then("the highlight list shows the note {string}", async ({ page }, note: string) => {
  await expect(page.locator(".reader-highlight-list-note")).toContainText(lines(note));
});

When("I click into the note", async ({ page }) => {
  await noteEditor(page).click();
});

Then("the note is being edited", async ({ page }) => {
  // A saved note is written in where it is clicked.
  await expect(page.getByRole("button", { name: "Edit note", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

When("I clear the note and press Escape", async ({ page }) => {
  await noteEditor(page).fill("");
  await noteEditor(page).press("Escape");
});

Then("the highlight offers {string}", async ({ page }, name: string) => {
  await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
});

When("I click on page {int}", async ({ page }, pageNumber: number) => {
  await mouseClick(page, page.locator(`.pdf-page[data-page='${pageNumber}']`));
});

Then("the highlight toolbar is closed", async ({ page }) => {
  await expect(page.getByRole("toolbar", { name: "Highlight", exact: true })).toHaveCount(0);
});

function mark(page: Page, color: string) {
  return page.locator(`.highlight-mark.is-${color}`).first();
}

function noteEditor(page: Page) {
  return page.getByRole("textbox", { name: "Note", exact: true });
}

/** Turns a written "\n" in a scenario into a line break. */
function lines(text: string): string {
  return text.replaceAll(String.raw`\n`, "\n");
}
