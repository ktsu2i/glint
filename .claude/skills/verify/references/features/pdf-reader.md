# PDF reader

The reader that renders PDFs with PDF.js: page turns, going to a page number, the slider, view settings, and restoring the reading position.

## Sub-features

- page-turn: "Previous page" and "Next page", arrow keys, PageUp / PageDown
- go-to-page: "Go to page" in the bottom bar turns into a "Page number" field; type a number and press Enter
- page-slider: "Page slider" picks a page. Hovering shows the page number and a preview
- toc: "Open table of contents" opens the outline; items jump to their page
- jump-history: a jump (table of contents, search result, bookmark or highlight list, slider marker, "Go to page", slider) marks the page it left on the page slider with a ring ("Back to Page N" on hover; `.reader-slider-bookmark.is-history`) that goes back when clicked; after going back the ring marks where going forward leads ("Forward to Page N"). ⌘[ / ⌘] do the same. Page turns are not jumps, and consecutive slider moves or results picked from one panel share one entry. The history lives only while the book is open
- view-menu: "View" switches pages (Single page / Spread), binding (Left binding / Right binding), and zoom (Zoom out / Zoom in / Fit page)
- magnifier: "Magnifier" in "View" (or the M key) turns on a band (`.pdf-magnifier`) that shows the lines under the pointer larger, drawn sharp by PDF.js. "Magnify less" / "Magnify more" set 125% to 250% (150% by default). The band ignores the pointer, so clicks, links, and selection reach the page below; it hides while a mouse button is down and when the pointer leaves the pages. PDF only, and neither setting is saved
- page-layout: the layout is saved per book as `book_reading_states.page_layout` once switched in "View". A book never switched keeps `''` and follows the default page layout in [settings](settings.md), shared with EPUBs; changing that default resets every book to `''`
- reading-position: the current page is saved, and the book opens there next time
- text-layer: the PDF.js text layer, which selection (highlights) and in-book search build on
- links: web and email links (`http`, `https`, `mailto`) in the PDF's link annotations become `.pdf-link` elements over the text layer. Clicking one opens it in the default browser instead of turning the chrome on or off. Page 1 of the generated PDF links its second body line to `https://example.com/glint`. The verify build does not open a browser; it writes the link to `opened-url` in the dialogs directory (shown by `go tool verify info`). Links to another page of the document (`a.pdf-link[href='#page=N']`, named "Go to Page N") open a preview of that page, scrolled to the spot the link names, after the pointer rests on them (`hover`); the preview's button or a click on the link goes there as a jump that "Back to Page N" can undo. Page 1's code line links to page 3

## How to get to it (user POV)

Click a card or "Continue" in the library. A book also opens right after import.

## Driving it with go tool verify

```bash
go tool verify wait ".text-layer[data-page='1'] span"
go tool verify press ArrowRight
go tool verify eval "document.querySelector('[aria-label=\"Go to page\"]')?.textContent"   # "2 / 3"

# go to a page number
go tool verify click button "Go to page"
go tool verify click-css "input[aria-label='Page number']"
go tool verify press Meta+A
go tool verify type 3
go tool verify press Enter

# right binding reverses the arrow keys
go tool verify click button "View"
go tool verify click button "Right binding"
go tool verify press Escape
go tool verify sql "select page_number, binding_direction from book_reading_states"

# the page layout is saved for the book
go tool verify click button "View"
go tool verify click button "Spread"
go tool verify eval "document.querySelectorAll('.pdf-canvas').length"     # 2 (1 on the last page)
go tool verify sql "select page_layout from book_reading_states"          # spread

# the magnifier follows the pointer (the third body line has a link over it, so hover the second)
go tool verify press m
go tool verify hover ".text-layer[data-page='1'] span:nth-of-type(2)"
go tool verify wait ".pdf-magnifier"
go tool verify screenshot /path/to/magnifier.png
go tool verify press m

# restore the reading position
go tool verify restart-app
go tool verify click button "/Continue generated-reader/"
go tool verify eval "document.querySelector('[aria-label=\"Go to page\"]')?.textContent"
```

For actions that change the rendering (zoom, spread, binding), also keep a `screenshot`.

## Gotchas

- The "Setting up fake worker" warning is expected. The PDF.js worker runs on the main thread on purpose (`frontend/src/shared/pdf/loadPdf.ts`).
- The text layer is created after rendering. Wait for `.text-layer[data-page='N'] span` before selecting or searching.
- With right binding, ArrowLeft goes forward. Check the current binding before testing keys.
- Read the current page from "Go to page" in the bottom bar (`N / 3`) or from the text under the title.
- Saving the reading position is asynchronous. Before `restart-app`, check with `sql` that `book_reading_states` was updated.
