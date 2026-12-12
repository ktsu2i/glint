import { expect, test } from "./fixtures";

test("starts on evergreen and keeps the theme picked in settings after a restart", async ({
  glint,
  page,
}) => {
  const root = page.locator("html");
  const style = (name: string) =>
    page.evaluate(
      (property) => getComputedStyle(document.documentElement).getPropertyValue(property),
      name,
    );
  await expect(root).toHaveAttribute("data-accent", "evergreen");
  const home = new URL(page.url());
  home.hash = "";

  // A hash change alone does not reload the page, so reload to switch screens.
  await page.goto(new URL("#settings", home).href);
  await page.reload();
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  const group = page.getByRole("group", { name: "Theme", exact: true });
  await expect(group.getByRole("button", { name: "Evergreen", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const ember = group.getByRole("button", { name: "Ember", exact: true });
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
  await expect.poll(() => style("--accent")).toBe("#c2410c");
  await expect.poll(() => style("--ambient-base")).toBe("#edeae6");
});

test("keeps an icon picked apart from the theme after a restart", async ({ glint, page }) => {
  const home = new URL(page.url());
  home.hash = "";
  const openAppearance = async () => {
    // A hash change alone does not reload the page, so reload to switch screens.
    await page.goto(new URL("#settings", home).href);
    await page.reload();
    await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  };
  const icon = (name: string) =>
    page
      .getByRole("group", { name: "Icon", exact: true })
      .getByRole("button", { name, exact: true });

  await openAppearance();
  await expect(icon("Evergreen")).toHaveAttribute("aria-pressed", "true");
  await icon("Coral on white").click();
  await expect(icon("Coral on white")).toHaveAttribute("aria-pressed", "true");
  await expect(icon("Coral")).toHaveAttribute("aria-pressed", "false");
  const theme = page.getByRole("group", { name: "Theme", exact: true });
  await theme.getByRole("button", { name: "Cobalt" }).click();
  await expect
    .poll(() =>
      glint.sql(
        "select key, value from app_settings where key in ('appearance.accent', 'appearance.icon') order by key",
      ),
    )
    .toEqual([
      { key: "appearance.accent", value: "cobalt" },
      { key: "appearance.icon", value: "coral-light" },
    ]);

  await glint.restart();
  await openAppearance();
  await expect(icon("Coral on white")).toHaveAttribute("aria-pressed", "true");
  await expect(theme.getByRole("button", { name: "Cobalt" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
