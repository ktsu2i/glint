import { expect } from "@playwright/test";
import type { Frame, Locator, Page } from "@playwright/test";
import type { GlintApp } from "./glintApp";

/** Imports a book through "Add Book" and the file dialog, which opens it in the reader. */
export async function importBook(glint: GlintApp, page: Page, path: string): Promise<void> {
  await glint.answerOpenFile(path);
  await page.getByRole("button", { name: "Add Book", exact: true }).click();
}

/** The first text span of a rendered PDF page. */
export function pdfText(page: Page, pageNumber: number): Locator {
  return page.locator(`.text-layer[data-page='${pageNumber}'] span`).first();
}

/**
 * The frame foliate-js renders the current EPUB section in, found by an
 * element it must show. The frame sits in a closed shadow root, so page
 * locators cannot reach it, but Playwright lists it as a child frame with a
 * blob: URL. Navigating replaces it, and the old frame can linger for a
 * moment, so match on content rather than taking the first blob: frame.
 */
export async function bookFrame(
  page: Page,
  shows: (frame: Frame) => Locator = (frame) => frame.locator("h1"),
): Promise<Frame> {
  let found: Frame | undefined;
  await expect
    .poll(async () => {
      const frames = page.frames().filter((frame) => frame.url().startsWith("blob:"));
      const visible = await Promise.all(
        frames.map(async (frame) =>
          shows(frame)
            .first()
            .isVisible()
            .catch(() => false),
        ),
      );
      found = frames.find((_, index) => visible[index]);
      return found !== undefined;
    }, "an EPUB section frame showing the expected content")
    .toBe(true);
  if (found === undefined) {
    throw new Error("no EPUB section frame");
  }
  return found;
}

/** The EPUB section frame whose chapter heading is visible. */
export async function chapterFrame(page: Page, heading: string): Promise<Frame> {
  return bookFrame(page, (frame) => frame.getByRole("heading", { name: heading }));
}

/**
 * Selects the text of one element by dragging across it with the mouse, the
 * way a reader would. Bounding boxes are in page coordinates, also for
 * elements inside the EPUB frame.
 */
export async function selectText(page: Page, target: Locator): Promise<void> {
  await target.waitFor();
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("the element to select has no box");
  }
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 1, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, y, { steps: 8 });
  await page.mouse.up();
}

/** Clicks the center of an element with the mouse, even when another layer covers it. */
export async function mouseClick(page: Page, target: Locator): Promise<void> {
  await target.waitFor();
  const box = await target.boundingBox();
  if (box === null) {
    throw new Error("the element to click has no box");
  }
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Restarts the app on the same data and reopens the last book with "Continue". */
export async function restartAndContinue(glint: GlintApp, page: Page): Promise<void> {
  await glint.restart();
  await page.reload();
  await page.getByRole("button", { name: /^Continue / }).click();
}
