import { createBdd } from "playwright-bdd";
import type { DataTable } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { openScreen } from "./common";

const { Given, When, Then } = createBdd(test);

Given("I switch the layout to {string}", async ({ page }, layout: string) => {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByRole("button", { name: layout, exact: true }).click();
});

Then("the layout is {string}", async ({ page }, layout: string) => {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await expect(page.getByRole("button", { name: layout, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
});

Then("the PDF shows {int} page(s) at a time", async ({ page }, count: number) => {
  await expect(page.locator(".pdf-canvas")).toHaveCount(count);
});

Then("the saved layouts are:", async ({ glint }, table: DataTable) => {
  const expected = table.hashes().map((row) => ({
    format: row["format"],
    page_layout: row["layout"],
  }));
  await expect
    .poll(() =>
      glint.sql(
        "select b.format, r.page_layout from books b join book_reading_states r on r.book_id = b.id order by b.format",
      ),
    )
    .toEqual(expected);
});

Then("no default layout is saved", ({ glint }) => {
  expect(
    glint.sql("select count(*) as count from app_settings where key = 'reader.pageLayout'"),
  ).toEqual([{ count: 0 }]);
});

Then("no book has its own layout saved", ({ glint }) => {
  expect(
    glint.sql("select count(*) as count from book_reading_states where page_layout <> ''"),
  ).toEqual([{ count: 0 }]);
});

When(
  "I choose {string} as the default layout in the settings",
  async ({ glint, page }, layout: string) => {
    await openScreen(glint, page, "#settings");
    await page.getByRole("tab", { name: "Reading", exact: true }).click();
    const choice = page.getByRole("button", { name: new RegExp(`^${layout}`) });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
  },
);
