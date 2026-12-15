import { createBdd } from "playwright-bdd";
import type { DataTable } from "playwright-bdd";
import { expect, fixture, test } from "../fixtures";
import { sidebar, startsWith } from "./common";

const { When, Then } = createBdd(test);

When("I add these files from the file dialog:", async ({ glint, page }, files: DataTable) => {
  await glint.answerOpenFile(...files.raw().map(([name]) => fixture(name ?? "")));
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();
});

When("I cancel the file dialog for adding books", async ({ glint, page }) => {
  // No answer is written, so the scripted dialog is cancelled.
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();
  await expect.poll(() => glint.lastDialog()).toMatchObject({ kind: "open-file" });
});

Then("the file dialog was titled {string}", async ({ glint }, title: string) => {
  expect(await glint.lastDialog()).toEqual({ kind: "open-file", title });
});

Then(
  "the library has the book {string} as a(n) {word} with {int} pages",
  ({ glint }, title: string, format: string, pageCount: number) => {
    expect(glint.sql("select title, format, page_count from books")).toEqual([
      { title, format: format.toLowerCase(), page_count: pageCount },
    ]);
  },
);

Then("the library has {int} book(s)", ({ glint }, count: number) => {
  expect(glint.sql("select count(*) as count from books")).toEqual([{ count }]);
});

Then("the shelf shows {int} book(s)", async ({ page }, count: number) => {
  await expect(page.locator("article")).toHaveCount(count);
});

Then("the shelf is titled {string}", async ({ page }, title: string) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
});

Then("an alert says {string}", async ({ page }, message: string) => {
  await expect(page.getByRole("alert")).toContainText(message);
});

Then("no book is open", async ({ page }) => {
  await expect(page.locator(".text-layer")).toHaveCount(0);
});

Then("no book has been opened yet", ({ glint }) => {
  expect(glint.sql("select count(*) as count from books where last_opened_at <> ''")).toEqual([
    { count: 0 },
  ]);
});

Then("the PDF gets its cover and search index without being opened", async ({ glint }) => {
  await expect
    .poll(() => glint.sql("select cover_thumbnail_status from books where format = 'pdf'"))
    .toEqual([{ cover_thumbnail_status: "ready" }]);
  await expect
    .poll(() =>
      glint.sql(
        "select count(*) as count from book_segments s join books b on b.id = s.book_id where b.format = 'pdf'",
      ),
    )
    .toEqual([{ count: 3 }]);
});

When(
  "I remove the book from the library and {word} the confirmation",
  async ({ glint, page }, answer: string) => {
    if (answer !== "accept" && answer !== "cancel") {
      throw new Error(`unknown answer: ${answer}`);
    }
    await glint.answerConfirm(answer);
    await page.locator("article").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Remove from Library", exact: true }).click();
    await expect.poll(() => glint.lastDialog()).toMatchObject({ kind: "confirm" });
  },
);

When("I filter the shelf by {string}", async ({ page }, filter: string) => {
  await page.getByRole("button", { name: /^Filter books/ }).click();
  await page.getByRole("menuitemradio", { name: filter }).click();
  await page.keyboard.press("Escape");
});

Then("the shelf filter {string} is checked", async ({ page }, filter: string) => {
  await page.getByRole("button", { name: /^Filter books/ }).click();
  await expect(page.getByRole("menuitemradio", { name: filter })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

When("I continue reading {string}", async ({ page }, title: string) => {
  await page.getByRole("button", { name: startsWith(`Continue ${title}`) }).click();
});

When("I open {string} from the shelf", async ({ page }, title: string) => {
  await page.getByRole("button", { name: startsWith(`Open ${title}`) }).click();
});

Then("the sidebar shows {string}", async ({ page }, name: string) => {
  await expect(sidebar(page).getByRole("button", { name, exact: true })).toBeVisible();
});

Then("the sidebar is shown", async ({ page }) => {
  await expect(sidebar(page)).toBeVisible();
});

Then("the sidebar is hidden", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  await expect(sidebar(page)).toHaveCount(0);
});

When("I hide the sidebar", async ({ page }) => {
  await page.getByRole("button", { name: "Hide sidebar" }).click();
});
