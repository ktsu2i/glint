import { expect, test } from "./fixtures";

test("uses an icon from the gallery and keeps it after a restart", async ({ glint, page }) => {
  const home = new URL(page.url());
  home.hash = "";
  // A hash change alone does not reload the page, so reload to switch screens.
  const open = async (hash: string) => {
    await page.goto(new URL(hash, home).href);
    await page.reload();
  };
  const icon = (name: string) =>
    page.locator(".icon-gallery-grid").getByRole("button", { name, exact: true });
  const panel = page.getByRole("complementary", { name: "Selected icon" });

  await open("#icons");
  await expect(page.getByText("101 icons")).toBeVisible();
  await expect(icon("Evergreen")).toHaveAttribute("aria-current", "true");
  await icon("Gold foil").click();
  await expect(panel.getByRole("heading", { name: "Gold foil" })).toBeVisible();
  await panel.getByRole("button", { name: "Use This Icon" }).click();
  await expect(panel.getByRole("button", { name: "In Use" })).toBeDisabled();
  await expect(icon("Gold foil")).toHaveAttribute("aria-current", "true");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'appearance.icon'"))
    .toEqual([{ value: "gold-foil" }]);

  await glint.restart();
  await open("#icons");
  await expect(icon("Gold foil")).toHaveAttribute("aria-current", "true");
  await expect(panel.getByRole("heading", { name: "Gold foil" })).toBeVisible();
  await expect(icon("Evergreen")).not.toHaveAttribute("aria-current");

  await open("#settings");
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await expect(page.getByText("In use: Gold foil")).toBeVisible();
  await expect(
    page
      .getByRole("group", { name: "Icon", exact: true })
      .getByRole("button", { name: "Evergreen", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});
