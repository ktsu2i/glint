import { expect, test } from "./fixtures";

test("starts on evergreen and keeps the accent picked in settings after a restart", async ({
  glint,
  page,
}) => {
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-accent", "evergreen");
  const home = new URL(page.url());
  home.hash = "";

  // A hash change alone does not reload the page, so reload to switch screens.
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  const ember = page.getByRole("button", { name: "Ember", exact: true });
  await ember.click();
  await expect(ember).toHaveAttribute("aria-pressed", "true");
  await expect(root).toHaveAttribute("data-accent", "ember");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'appearance.accent'"))
    .toEqual([{ value: "ember" }]);

  await glint.restart();
  await page.goto(home.href);
  await page.reload();

  await expect(root).toHaveAttribute("data-accent", "ember");
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent")),
    )
    .toBe("#c2410c");
});

test("keeps the background neutral until the accent is asked to tint it", async ({
  glint,
  page,
}) => {
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-tint", "off");
  const home = new URL(page.url());
  home.hash = "";

  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  const tint = page.getByRole("switch", { name: "Tint the background with the theme color" });
  await expect(tint).toHaveAttribute("aria-checked", "false");
  await tint.click();
  await expect(tint).toHaveAttribute("aria-checked", "true");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'appearance.tint'"))
    .toEqual([{ value: "true" }]);

  await glint.restart();
  await page.goto(home.href);
  await page.reload();
  await expect(root).toHaveAttribute("data-tint", "on");
});
