import { expect, test } from "./fixtures";

test("uses an icon from the gallery and keeps it after a restart", async ({ glint, page }) => {
  const home = new URL(page.url());
  home.hash = "";
  // A hash change alone does not reload the page, so reload to switch screens.
  const open = async (hash: string) => {
    await page.goto(new URL(hash, home).href);
    await page.reload();
  };
  const detail = page.getByRole("complementary", { name: "Selected icon" });

  await open("#icons");
  await expect(page.getByText("101 icons")).toBeVisible();
  await expect(detail.getByRole("heading", { name: "Evergreen" })).toBeVisible();
  await page.getByRole("button", { name: "Gold foil", exact: true }).click();
  await expect(detail.getByRole("heading", { name: "Gold foil" })).toBeVisible();
  await detail.getByRole("button", { name: "Use This Icon" }).click();
  await expect(detail.getByRole("button", { name: "In Use" })).toBeDisabled();
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'appearance.icon'"))
    .toEqual([{ value: "gold-foil" }]);

  await glint.restart();
  await open("#icons");
  await expect(detail.getByRole("heading", { name: "Gold foil" })).toBeVisible();
  await expect(detail.getByRole("button", { name: "In Use" })).toBeDisabled();

  await open("#settings");
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await expect(page.getByText("In use: Gold foil")).toBeVisible();
  await expect(
    page
      .getByRole("group", { name: "Icon", exact: true })
      .getByRole("button", { name: "Evergreen", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});
