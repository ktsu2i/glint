import type { Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { sidebar, startsWith } from "./common";

const { When, Then } = createBdd(test);

When("I create the collection {string}", async ({ page }, name: string) => {
  await sidebar(page).getByRole("button", { name: "New Collection", exact: true }).click();
  await page.getByRole("textbox", { name: "Collection name", exact: true }).fill(name);
  await page.keyboard.press("Enter");
});

When(
  "I drag the {word} book onto {string} in the sidebar",
  async ({ page }, format: string, target: string) => {
    await bookCard(page, format).dragTo(
      sidebar(page).getByRole("button", { name: target, exact: true }),
    );
  },
);

Then("the collection {string} holds only the PDF book", ({ glint }, name: string) => {
  expect(
    glint.sql(
      "select c.name, b.format from collection_books cb join collections c on c.id = cb.collection_id join books b on b.id = cb.book_id",
    ),
  ).toEqual([{ name, format: "pdf" }]);
});

When(
  "I add the {word} book to the collection {string} from its menu",
  async ({ page }, format: string, name: string) => {
    await bookCard(page, format).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Add to Collection", exact: true }).click();
    await page.getByRole("menuitemcheckbox", { name, exact: true }).click();
    // A checkbox item keeps the menu open, and the open menu hides the rest of the page.
    await expect(page.getByRole("menuitemcheckbox", { name, checked: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  },
);

When("I open {string} in the sidebar", async ({ page }, name: string) => {
  await sidebar(page).getByRole("button", { name, exact: true }).click();
});

When(
  "I rename the collection {string} to {string}",
  async ({ page }, name: string, newName: string) => {
    await collectionButton(page, name).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
    await page.getByRole("textbox", { name: `New name for ${name}`, exact: true }).fill(newName);
    await page.keyboard.press("Enter");
  },
);

When(
  "I delete the collection {string} and accept the confirmation",
  async ({ glint, page }, name: string) => {
    await glint.answerConfirm("accept");
    await collectionButton(page, name).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete Collection", exact: true }).click();
  },
);

Then("the sidebar has no collection {string}", async ({ page }, name: string) => {
  await expect(collectionButton(page, name)).toHaveCount(0);
});

Then("no collections are saved", ({ glint }) => {
  expect(glint.sql("select count(*) as count from collections")).toEqual([{ count: 0 }]);
  expect(glint.sql("select count(*) as count from collection_books")).toEqual([{ count: 0 }]);
});

/** A book's card on the shelf, found by its format badge. */
function bookCard(page: Page, format: string) {
  return page.locator("article").filter({ has: page.getByText(format, { exact: true }) });
}

/** A collection in the sidebar, whose name is followed by its book count. */
function collectionButton(page: Page, name: string) {
  return sidebar(page).getByRole("button", { name: startsWith(`${name} (`) });
}
