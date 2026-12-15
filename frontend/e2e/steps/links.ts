import { createBdd } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { chapterFrame } from "../reader";

const { When, Then } = createBdd(test);

When("I click the link {string} on the page", async ({ page }, name: string) => {
  await page.getByRole("link", { name }).click();
});

When("I click the web link in the chapter {string}", async ({ page }, heading: string) => {
  const frame = await chapterFrame(page, heading);
  await frame.locator("#web-link").click();
});

Then("{string} opens in the default browser", async ({ glint }, url: string) => {
  await expect.poll(() => glint.openedUrl()).toBe(url);
});

Then("Glint stays on its own page", async ({ glint, page }) => {
  await expect(page).toHaveURL(`${glint.url}/`);
  expect(page.context().pages()).toHaveLength(1);
});

When("I hover over the link {string}", async ({ page }, name: string) => {
  await page.getByRole("link", { name }).hover();
});

Then("a preview of page {int} is shown", async ({ page }, pageNumber: number) => {
  await expect(
    page.getByRole("dialog", { name: `Preview of Page ${pageNumber}` }).locator("canvas"),
  ).toBeVisible();
});

When("I go to page {int} from the preview", async ({ page }, pageNumber: number) => {
  await page
    .getByRole("dialog", { name: `Preview of Page ${pageNumber}` })
    .getByRole("button", { name: `Go to Page ${pageNumber}` })
    .click();
});

Then("the preview is closed", async ({ page }) => {
  await expect(page.getByRole("dialog", { name: /^Preview of / })).toBeHidden();
});

When(
  "I click the footnote reference in the chapter {string}",
  async ({ page }, heading: string) => {
    const frame = await chapterFrame(page, heading);
    await frame.locator("#note-ref").click();
  },
);

Then("a footnote says {string}", async ({ page }, text: string) => {
  await expect(page.getByRole("dialog", { name: "Footnote" })).toContainText(text);
});

Then(
  "the footnote reference in the chapter {string} is still in view",
  async ({ page }, heading: string) => {
    const frame = await chapterFrame(page, heading);
    await expect(frame.locator("#note-ref")).toBeInViewport();
  },
);

Then("the footnote is closed", async ({ page }) => {
  await expect(page.getByRole("dialog", { name: "Footnote" })).toBeHidden();
});
