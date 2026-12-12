import { expect, fixture, test } from "./fixtures";

const pdf = fixture("generated-reader.pdf");

test("imports a PDF, opens it, and keeps the reading position after a restart", async ({
  glint,
  page,
}) => {
  await glint.answerOpenFile(pdf);
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();

  await expect(page.locator(".text-layer[data-page='1'] span").first()).toBeVisible();
  expect(await glint.lastDialog()).toEqual({
    kind: "open-file",
    title: "Add books to the library",
  });
  expect(glint.sql("select title, format, page_count from books")).toEqual([
    { title: "generated-reader", format: "pdf", page_count: 3 },
  ]);

  await page.keyboard.press("ArrowRight");
  const pageIndicator = page.getByRole("button", { name: "Go to page", exact: true });
  await expect(pageIndicator).toHaveText("2 / 3");
  await expect
    .poll(() => glint.sql("select page_number from book_reading_states"))
    .toEqual([{ page_number: 2 }]);

  await glint.restart();
  await page.reload();
  await page.getByRole("button", { name: /^Continue generated-reader/ }).click();

  await expect(page.locator(".text-layer[data-page='2'] span").first()).toBeVisible();
  await expect(pageIndicator).toHaveText("2 / 3");
});

test("adds several books at once, stays in the library, and names files it could not add", async ({
  glint,
  page,
}) => {
  await glint.answerOpenFile(
    pdf,
    fixture("generated-reader.epub"),
    fixture("generated-reader-drm.epub"),
  );
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();

  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.getByRole("alert")).toContainText(
    "Some files could not be added. generated-reader-drm.epub: This EPUB is DRM-protected and cannot be opened.",
  );
  await expect(page.locator(".text-layer")).toHaveCount(0);
  expect(glint.sql("select format, last_opened_at from books order by format")).toEqual([
    { format: "epub", last_opened_at: "" },
    { format: "pdf", last_opened_at: "" },
  ]);
  const places = page.getByRole("navigation", { name: "Library and collections" });
  await expect(places.getByRole("button", { name: "All Books (2)" })).toBeVisible();
  // The PDF gets its cover and search index without being opened.
  await expect
    .poll(() => glint.sql("select cover_thumbnail_status from books where format = 'pdf'"))
    .toEqual([{ cover_thumbnail_status: "ready" }]);
  await expect
    .poll(() =>
      glint.sql(
        "select count(*) as count from book_segments s join books b on b.id = s.book_id where b.format = 'pdf'",
      ),
    )
    .toEqual([{ count: 3 }]);
});

test("adds nothing when the file dialog is cancelled", async ({ glint, page }) => {
  // No answer is written, so the scripted dialog is cancelled.
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();

  await expect.poll(() => glint.lastDialog()).toMatchObject({ kind: "open-file" });
  await expect(page.locator("article")).toHaveCount(0);
  expect(glint.sql("select count(*) as count from books")).toEqual([{ count: 0 }]);
});

test("removes a book only after the confirmation is accepted", async ({ glint, page }) => {
  await glint.answerOpenFile(pdf);
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();
  await expect(page.locator(".text-layer[data-page='1'] span").first()).toBeVisible();
  await page.getByRole("button", { name: "Library", exact: true }).click();

  const card = page.locator("article");
  await glint.answerConfirm("cancel");
  await card.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove from Library", exact: true }).click();
  await expect.poll(() => glint.lastDialog()).toMatchObject({ kind: "confirm" });
  await expect(card).toHaveCount(1);
  expect(glint.sql("select count(*) as count from books")).toEqual([{ count: 1 }]);

  await glint.answerConfirm("accept");
  await card.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove from Library", exact: true }).click();
  await expect(card).toHaveCount(0);
  expect(glint.sql("select count(*) as count from books")).toEqual([{ count: 0 }]);
});

test("filters the shelf from the top bar and keeps the filter after reading", async ({
  glint,
  page,
}) => {
  await glint.answerOpenFile(pdf);
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();
  await expect(page.locator(".text-layer[data-page='1'] span").first()).toBeVisible();
  await page.getByRole("button", { name: "Library", exact: true }).click();

  await page.getByRole("button", { name: "Filter books", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Unread (0)" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All Books");
  await expect(page.getByText("0 books · Unread")).toBeVisible();
  await expect(page.getByText("No books match this filter.")).toBeVisible();

  await page.getByRole("button", { name: "Filter books: Unread" }).click();
  await page.getByRole("menuitemradio", { name: "Reading (1)" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("article")).toHaveCount(1);
  await page.getByRole("button", { name: /^Continue generated-reader/ }).click();
  await expect(page.locator(".text-layer[data-page='1'] span").first()).toBeVisible();
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(page.getByText("1 book · Reading")).toBeVisible();
  await page.getByRole("button", { name: "Filter books: Reading" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Reading (1)" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});

test("hides the sidebar and keeps it hidden after reading", async ({ glint, page }) => {
  await glint.answerOpenFile(pdf);
  await page.getByRole("button", { name: "Add Book", exact: true }).first().click();
  await expect(page.locator(".text-layer[data-page='1'] span").first()).toBeVisible();
  await page.getByRole("button", { name: "Library", exact: true }).click();

  const filters = page.getByRole("navigation", { name: "Library and collections" });
  await expect(filters).toBeVisible();
  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await expect(filters).toHaveCount(0);
  await expect(page.locator("article")).toHaveCount(1);

  await page.getByRole("button", { name: /^Open generated-reader/ }).click();
  await expect(page.locator(".text-layer[data-page='1'] span").first()).toBeVisible();
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  await expect(filters).toHaveCount(0);

  await page.keyboard.press("Meta+B");
  await expect(filters).toBeVisible();
});
