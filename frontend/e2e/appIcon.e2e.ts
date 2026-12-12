import { expect, test } from "./fixtures";

test("keeps the app icon picked in settings after a restart without recoloring the app", async ({
  glint,
  page,
}) => {
  const root = page.locator("html");
  const accent = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent"));
  const home = new URL(page.url());
  home.hash = "";

  // A hash change alone does not reload the page, so reload to switch screens.
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await expect(page.getByRole("button", { name: "Evergreen", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const ember = page.getByRole("button", { name: "Ember", exact: true });
  await ember.click();
  await expect(ember).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'appearance.accent'"))
    .toEqual([{ value: "ember" }]);

  await glint.restart();
  await page.goto(home.href);
  await page.reload();
  await expect(root).not.toHaveAttribute("data-accent");
  await expect.poll(accent).toBe("#047857");

  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ember", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
