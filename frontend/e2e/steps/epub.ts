import { createBdd } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { chapterFrame } from "../reader";

const { When, Then } = createBdd(test);

Then("the book is indexed as {int} sections", ({ glint }, count: number) => {
  expect(glint.sql("select kind, location from book_segments order by ordinal")).toEqual(
    Array.from({ length: count }, (_, index) => ({ kind: "section", location: `spine:${index}` })),
  );
});

When("I click the active content in the chapter {string}", async ({ page }, heading: string) => {
  const frame = await chapterFrame(page, heading);
  const handler = frame.locator("#active-handler");
  await expect(handler).toBeVisible();
  await handler.click();
  await frame.locator("#active-link").click();
});

Then(
  "the chapter {string} has no active content and none of it ran",
  async ({ page }, heading: string) => {
    const frame = await chapterFrame(page, heading);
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
  },
);
