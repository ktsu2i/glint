import type { Page } from "@playwright/test";
import { createBdd } from "playwright-bdd";
import { expect, test } from "../fixtures";
import { openScreen } from "./common";

const { When, Then } = createBdd(test);

// Theme and icon in the Appearance tab

Then("the app uses the {string} theme", async ({ page }, accent: string) => {
  await expect(page.locator("html")).toHaveAttribute("data-accent", accent);
});

Then(
  "the accent color is {string} on the ambient base {string}",
  async ({ page }, accent: string, base: string) => {
    await expect.poll(() => cssVariable(page, "--accent")).toBe(accent);
    await expect.poll(() => cssVariable(page, "--ambient-base")).toBe(base);
  },
);

When("I pick the theme {string}", async ({ page }, name: string) => {
  await choice(page, "Theme", name).click();
});

Then("the theme {string} is selected", async ({ page }, name: string) => {
  await expect(choice(page, "Theme", name)).toHaveAttribute("aria-pressed", "true");
});

When("I pick the icon {string}", async ({ page }, name: string) => {
  await choice(page, "Icon", name).click();
});

Then("the icon {string} is selected", async ({ page }, name: string) => {
  await expect(choice(page, "Icon", name)).toHaveAttribute("aria-pressed", "true");
});

Then("the icon {string} is not selected", async ({ page }, name: string) => {
  await expect(choice(page, "Icon", name)).toHaveAttribute("aria-pressed", "false");
});

// Icon gallery

When("I open the icon gallery", async ({ glint, page }) => {
  await openScreen(glint, page, "#icons");
});

When("I select {string} in the gallery", async ({ page }, name: string) => {
  await galleryIcon(page, name).click();
});

Then("the gallery shows {string} as the selected icon", async ({ page }, name: string) => {
  await expect(selectedIcon(page).getByRole("heading", { name })).toBeVisible();
});

When("I use the selected icon", async ({ page }) => {
  await selectedIcon(page).getByRole("button", { name: "Use This Icon" }).click();
});

Then("the selected icon is in use", async ({ page }) => {
  await expect(selectedIcon(page).getByRole("button", { name: "In Use" })).toBeDisabled();
});

Then("the gallery marks {string} as the current icon", async ({ page }, name: string) => {
  await expect(galleryIcon(page, name)).toHaveAttribute("aria-current", "true");
});

Then("the gallery does not mark {string} as the current icon", async ({ page }, name: string) => {
  await expect(galleryIcon(page, name)).not.toHaveAttribute("aria-current");
});

// Shortcuts

When("I change the key for {string} to {string}", async ({ page }, action: string, key: string) => {
  await page.getByRole("button", { name: `Change the key for ${action}`, exact: true }).click();
  await page.keyboard.press(key);
});

When("I remove the key for {string}", async ({ page }, action: string) => {
  await page.getByRole("button", { name: `Remove the key for ${action}`, exact: true }).click();
});

Then("the key for {string} is {string}", async ({ page }, action: string, key: string) => {
  await expect(
    page.getByRole("button", { name: `Change the key for ${action}`, exact: true }),
  ).toHaveText(key);
});

function choice(page: Page, group: string, name: string) {
  return page
    .getByRole("group", { name: group, exact: true })
    .getByRole("button", { name, exact: true });
}

function galleryIcon(page: Page, name: string) {
  return page.locator(".icon-gallery-grid").getByRole("button", { name, exact: true });
}

function selectedIcon(page: Page) {
  return page.getByRole("complementary", { name: "Selected icon" });
}

function cssVariable(page: Page, name: string): Promise<string> {
  return page.evaluate(
    (property) => getComputedStyle(document.documentElement).getPropertyValue(property),
    name,
  );
}
