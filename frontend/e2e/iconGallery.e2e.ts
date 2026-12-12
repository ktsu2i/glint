import { expect, test } from "./fixtures";

test("uses an icon from the gallery and keeps it after a restart", async ({ glint, page }) => {
  const home = new URL(page.url());
  home.hash = "";
  // A hash change alone does not reload the page, so reload to switch screens.
  const open = async (hash: string) => {
    await page.goto(new URL(hash, home).href);
    await page.reload();
  };
  const icon = (name: string) => page.getByRole("button", { name, exact: true });

  await open("#icons");
  await expect(page.getByText("101 icons")).toBeVisible();
  await expect(icon("Evergreen")).toHaveAttribute("aria-pressed", "true");
  await icon("Gold foil").click();
  await expect(icon("Gold foil")).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => glint.sql("select value from app_settings where key = 'appearance.icon'"))
    .toEqual([{ value: "gold-foil" }]);

  await glint.restart();
  await open("#icons");
  await expect(icon("Gold foil")).toHaveAttribute("aria-pressed", "true");
  await expect(icon("Evergreen")).toHaveAttribute("aria-pressed", "false");

  await open("#settings");
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await expect(page.getByText("In use: Gold foil")).toBeVisible();
  await expect(
    page
      .getByRole("group", { name: "Icon", exact: true })
      .getByRole("button", { name: "Evergreen", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
});
