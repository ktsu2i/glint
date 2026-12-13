import { expect, fixture, test } from "./fixtures";
import { importBook, pdfText, restartAndContinue } from "./reader";

test("turns PDF pages with keys chosen in the settings, also after a restart", async ({
  glint,
  page,
}) => {
  const home = new URL(page.url());
  home.hash = "";
  // The settings window is the same page with #settings; a hash change alone does not reload.
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Shortcuts", exact: true }).click();
  await page.getByRole("button", { name: "Change the key for Next page", exact: true }).click();
  await page.keyboard.press("j");
  await page
    .getByRole("button", { name: "Remove the key for Turn to the right page", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Change the key for Next page", exact: true }),
  ).toHaveText("J");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'shortcuts'"))
    .toEqual([{ value: '{"reader.nextPage":"J","reader.pageRight":""}' }]);

  await page.goto(home.href);
  await page.reload();
  await importBook(glint, page, fixture("generated-reader.pdf"));
  await expect(pdfText(page, 1)).toBeVisible();
  const pageIndicator = page.getByRole("button", { name: "Go to page", exact: true });
  await expect(pageIndicator).toHaveText("1 / 3");
  // → and Page Down no longer turn the page; J does.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("PageDown");
  await page.keyboard.press("j");
  await expect(pageIndicator).toHaveText("2 / 3");
  await expect
    .poll(() => glint.sql("select page_number from book_reading_states"))
    .toEqual([{ page_number: 2 }]);

  await restartAndContinue(glint, page);

  await expect(pageIndicator).toHaveText("2 / 3");
  await page.keyboard.press("j");
  await expect(pageIndicator).toHaveText("3 / 3");
});
