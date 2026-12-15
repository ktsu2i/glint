# Library

The bookshelf screen: importing books, sorting, renaming, removing, covers, and continuing a book.

## Sub-features

- import: choose a file from "Add Book" (the empty library shows a second "Add Book"; `click` picks the top bar one, which comes first. ⌘O also works anywhere in the library), import it, and open it in the reader right away
- recently-opened: the last opened book appears under "Recently opened" at the bottom of the sidebar; "Continue" opens it where it was left
- book-card: each card under "Imported books". Clicking opens the book. Shows progress such as `2 / 3 pages`
- sort: the "Sort books: …" menu switches between Recently Opened, Date Added, Title, and Reading Progress
- shelf: the "Library and collections" sidebar chooses where the books come from: "All Books" alone at the top, or one collection under "Collections". Each button is named with its count, such as `All Books (2)`, and the shown one is `[pressed]`. The top bar title follows the shelf
- filter: the funnel button next to the sort button in the top bar ("Filter books") opens a menu with two radio groups, "Status" (All, Reading, Unread, Finished) and "Format" (All, PDF, EPUB). Each item is named with how many books on the current shelf it would show, such as `Unread (1)`; picking one keeps the menu open. While filtered, the button is named "Filter books: Unread · EPUB", turns the accent color, the menu offers "Clear Filters", and the top bar count reads like `1 book · Unread · EPUB`. The filter stays when the shelf changes and is hidden during a library search. Shelf and filter survive a trip to the reader but not a restart
- sidebar-toggle: the top bar button "Hide sidebar" (or Meta+B) hides the sidebar, and "Show sidebar" brings it back. Hiding it during a library search leaves the search; Meta+F shows the sidebar again to search. Hidden or shown survives a trip to the reader but not a restart. Hovering the button shows a tooltip with its name and `⌘B` (`hover ".library-sidebar-toggle"`, then `wait ".library-sidebar-tooltip"`)
- collections: the "Collections" group in the sidebar lists the reader's own collections, named with their counts like the filters. "New Collection" (+) or Meta+N opens a name field (Enter creates, Escape cancels); Meta+N shows a hidden sidebar first, and hiding the sidebar drops an unfinished name. Hovering + shows a tooltip with its name and `⌘N` (`hover ".library-sidebar-add"`, then `wait ".library-sidebar-tooltip"`). Dragging a book card onto a collection adds it; the card menu's "Add to Collection" submenu checks or unchecks each collection. Right-clicking a collection offers Rename and Delete Collection (after a confirmation; its books stay in the library, and a shown collection falls back to All Books). Collections are stored in `collections` and `collection_books` and survive a restart
- book-menu: right-click a card for Rename, Add to Collection (only when a collection exists), Choose File Again… (only when the file is missing), and Remove from Library
- remove: removes the book after a confirmation, together with its highlights, bookmarks, reading position, and text index
- cover: after import, a cover is generated from the first PDF page and shown on the card
- import-errors: an unsupported file, a PDF without a PDF header, and a DRM-protected EPUB are refused with a message in the library; nothing is added
- broken-pdf: a file with a PDF header but a broken body is imported, then fails to open in the reader
- relink: when a book's stored file is missing, its card shows "File not found" and "Choose the file for <title> again"; choosing a file of the same format restores it, a different format is refused

## How to get to it (user POV)

It is the first screen when the app starts. From the reader, "Library" at the top left goes back.

## Driving it with go tool verify

```bash
# import (success)
go tool verify dialog open-file frontend/testdata/generated-reader.pdf
go tool verify click button "Add Book"
go tool verify wait ".text-layer[data-page='1'] span"
go tool verify dialog last          # open-file / Add books to the library
go tool verify sql "select title, format, page_count, cover_thumbnail_status from books"
go tool verify sql "select count(*) from book_segments"

# import several files at once: the library stays open, and a file that fails is named in the alert
go tool verify dialog open-file frontend/testdata/generated-reader.pdf frontend/testdata/generated-reader.epub frontend/testdata/generated-reader-drm.epub
go tool verify click button "Add Book"
go tool verify snapshot             # two cards, alert names generated-reader-drm.epub
go tool verify sql "select format, cover_thumbnail_status from books"

# import cancelled: click without writing an answer. No book is added
go tool verify click button "Add Book"

# import with the keyboard shortcut (same dialog as "Add Book")
go tool verify press Meta+o

# continue reading
go tool verify click button "Library"
go tool verify click button "/Continue generated-reader/"

# filter the shelf from the top bar
go tool verify click button "Filter books"
go tool verify click menuitemradio "/^PDF \\(/"
go tool verify press Escape
go tool verify snapshot          # heading "All Books" [level=1], "1 book · PDF", only the PDF card
go tool verify click button "Filter books: PDF"
go tool verify click menuitem "Clear Filters"

# collections: create one, add a book from the card menu, then show it
go tool verify click button "New Collection"
go tool verify type "Work"
go tool verify press Enter
go tool verify right-click article
go tool verify click menuitem "Add to Collection"
go tool verify click menuitemcheckbox "Work"
go tool verify press Escape
go tool verify press Escape
go tool verify click button "/^Work \\(/"
go tool verify sql "select c.name, cb.book_id from collection_books cb join collections c on c.id = cb.collection_id"

# hide and show the sidebar
go tool verify click button "Hide sidebar"
go tool verify wait "[data-sidebar='hidden']"   # no navigation "Library and collections" in snapshot
go tool verify press Meta+b
go tool verify wait "nav.library-sidebar"

# remove (cancel first, then accept)
go tool verify right-click article
go tool verify dialog confirm cancel
go tool verify click menuitem "Remove from Library"
go tool verify sql "select count(*) from books"        # still 1
go tool verify right-click article
go tool verify dialog confirm accept
go tool verify click menuitem "Remove from Library"
go tool verify wait article detached
go tool verify sql "select (select count(*) from books), (select count(*) from book_highlights), (select count(*) from book_bookmarks)"
```

```bash
# import errors: an unsupported file, a PDF without a header, a DRM-protected EPUB
mkdir -p "$TMPDIR/glint-bad" && printf 'plain text\n' > "$TMPDIR/glint-bad/notes.txt" && printf 'not a pdf\n' > "$TMPDIR/glint-bad/no-header.pdf"
go tool verify dialog open-file "$TMPDIR/glint-bad/notes.txt"
go tool verify click button "Add Book"
go tool verify snapshot          # alert "Glint can only import PDF or EPUB files."
go tool verify dialog open-file "$TMPDIR/glint-bad/no-header.pdf"
go tool verify click button "Add Book"
go tool verify snapshot          # alert "This file is not a valid PDF and cannot be imported."
go tool verify dialog open-file frontend/testdata/generated-reader-drm.epub
go tool verify click button "Add Book"
go tool verify snapshot          # alert "This EPUB is DRM-protected and cannot be opened."
go tool verify sql "select count(*) from books"        # 0

# a PDF header with a broken body is imported but cannot be read
printf '%%PDF-1.7\nbroken\n' > "$TMPDIR/glint-bad/broken.pdf"
go tool verify dialog open-file "$TMPDIR/glint-bad/broken.pdf"
go tool verify click button "Add Book"
go tool verify snapshot          # region "PDF reader" with alert "This PDF is damaged and cannot be opened.", controls disabled
go tool verify sql "select title, cover_thumbnail_status from books"     # broken|failed

# relink: delete the stored copy, then choose the file again
go tool verify dialog open-file frontend/testdata/generated-reader.pdf
go tool verify click button "Add Book"
go tool verify click button "Library"
go tool verify info              # the database path; books are stored next to it in books/<id>/
rm "<directory of the database>/books/<id>/generated-reader.pdf"
go tool verify reload
go tool verify snapshot          # "File not found", button "Choose the file for generated-reader again"
go tool verify click button "Choose the file for generated-reader again"    # no answer: cancelled, still missing
go tool verify dialog last       # open-file / Choose the book file again
go tool verify dialog open-file frontend/testdata/generated-reader.epub
go tool verify click button "Choose the file for generated-reader again"    # alert: format does not match
go tool verify dialog open-file frontend/testdata/generated-reader.pdf
go tool verify click button "Choose the file for generated-reader again"
go tool verify wait ".text-layer[data-page='1'] span"
```

Switch the language to Japanese in [settings](settings.md) and repeat the error paths to check the translated messages.

To sort, click "Sort books: …", read the item names with `snapshot`, then pick one. Check the card order with `snapshot`.

## Gotchas

- Imported books are copied into the data directory (`home/Library/Application Support/Glint/books/<id>/`). Deleting the original file does not make the book "File not found". To get a missing file, delete the copy instead.
- Importing the same file again does not add a book; it opens the existing one (`file_hash` is unique).
- The card menu is a context menu opened by right-click. `hover` does not show it.
- The cover and the text index are built asynchronously after the book opens. Do not conclude while `cover_thumbnail_status` is `pending`; wait for `ready` or `failed`.
- Errors appear as an `alert` inside the "Library" region and stay until the next action. Read the text with `snapshot`.
- The native file dialog filters to PDF and EPUB, so an unsupported file reaches Glint only by drag and drop in the app. The scripted dialog reaches the same backend check.
- A broken PDF with a valid header is still added to the library: Go only checks the header, and PDF.js parses the body when the book opens. The reader shows "This PDF is damaged and cannot be opened." below the top bar with no page placeholder. Cover generation fails (`failed`) and indexing logs "Book indexing failed" in `console`. This is the current behavior; update this line if it changes.
- While a book's file is missing, there is no "Continue" button for it; use the card's "Choose the file for <title> again".
- The driver has no drag command, so dragging a card onto a collection is covered by `frontend/e2e/features/collections.feature` (Playwright `dragTo`). Use the card menu's "Add to Collection" here.
- A checkbox item in "Add to Collection" keeps the menu open, and the open menu hides the rest of the page from `snapshot`. Press Escape twice before reading the sidebar.
- `dialog last` only remembers the most recent dialog. Read it right after the action you want to check.
