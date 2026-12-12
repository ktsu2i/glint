# MCP server

`Glint mcp` serves the library to AI clients over stdio. It runs without the app window, opens the database read-only on every tool call, and never changes anything. Access is controlled by "AI agent access" in [settings](settings.md).

## Sub-features

- list-books: `list_books` lists every book with `id`, `title`, `format`, `page_count`, `indexed_pages`, `last_read_page`, `last_opened_at`, and `status` (`unread`, `reading`, or `finished`, as the library's status filter counts them). Optional `collection_id`, `status`, and `format` (`pdf` or `epub`) narrow the list and combine like the library's shelf and filter menu
- collections: `list_collections` lists collections in the order they were made, with `id`, `name`, and `book_ids` in the order the books were added
- current-page: `get_current_page` returns the page the user is on and its text. Without `book_id` it uses the most recently opened book. For an EPUB, `page` is the section number
- toc: `get_table_of_contents` lists headings with `path`, `level`, `first_page`, and `last_page`. A PDF uses its outline; an EPUB uses its nav, one section per chapter in the generated book
- read-pages: `read_pages` (`book_id`, `first_page`, `last_page`) returns each page's text and heading. Long reads stop at a size limit and return `next_page`; pages not indexed yet are listed in `missing_pages`
- read-chapter: `read_chapter` (`book_id`, `heading`) reads the pages under a heading path from `get_table_of_contents`
- search: `search_text` (`query`, optional `book_id`, `limit`) returns pages with excerpts and `match_count`; without `book_id` it searches the whole library. Matching follows [book-search](book-search.md)
- highlights: `get_highlights` returns `page`, `color`, `text`, and `note` (when there is one) of each highlight
- notes: `get_notes` (optional `book_id`, `limit`) lists highlights that have a note, newest first, with `book_id`, `title`, `page`, `color`, `text`, `note`, and `created_at`; without `book_id` it covers the whole library
- bookmarks: `get_bookmarks` returns `page`, plus `progress` for an EPUB
- live-data: every call opens the database again, so it sees what the app saved last (page turns, new highlights and bookmarks) without a restart
- read-only: calls change no rows, not even `last_opened_at` or the reading state
- access-off: with the "Let AI agents read your library" switch off in the Integrations settings tab, every tool answers with an error asking the user to turn access on. Turning it back on works again on the next call
- errors: an unknown `book_id`, an unknown `collection_id`, a `status` or `format` outside the listed values, an unknown heading path, a query outside 1–200 characters or over 12 words, and arguments that do not match the tool's schema each answer with an error that tells the model what to do next

## How to get to it (user POV)

The user adds Glint to an AI client with the command or config shown in Settings → MCP → "Add to an AI agent". The client starts `Glint mcp` and calls the tools while the user chats; the user never sees the tools directly.

## Driving it with go tool verify

`go tool verify mcp <tool> [json]` starts the built binary as `<binary> mcp` on the instance's data, the way a client does, calls one tool, and prints its structured result. A tool error exits with status 1 and prints `error: <tool> answered with an error: …`. Drive the app first to create the state the tool should read.

```bash
go tool verify mcp list_books                     # {"books": []} on a fresh start

# a PDF on page 2, with a bookmark and a highlight
go tool verify dialog open-file frontend/testdata/generated-reader.pdf
go tool verify click button "Add Book"
go tool verify wait ".text-layer[data-page='1'] span"
go tool verify press ArrowRight
go tool verify wait ".text-layer[data-page='2'] span"
go tool verify click button "Save page 2"
go tool verify select-text ".text-layer[data-page='2'] span"
go tool verify click button "Highlight in green"
go tool verify mouse-click ".highlight-mark.is-green"
go tool verify click button "Add note"
go tool verify type "Compare with page 3."
go tool verify press Meta+Enter
go tool verify wait ".reader-highlight-note"
go tool verify mcp list_books                     # indexed_pages 3, last_read_page 2; copy the id
go tool verify mcp get_current_page               # page 2, heading "Section 1: Context Budgets"
go tool verify mcp get_bookmarks '{"book_id":"<id>"}'
go tool verify mcp get_highlights '{"book_id":"<id>"}'    # green, the selected text, the note
go tool verify mcp get_notes                      # the note with the book's title and page 2
go tool verify mcp get_table_of_contents '{"book_id":"<id>"}'   # Section 1 (pages 1–2), Section 2 (page 3)
go tool verify mcp read_pages '{"book_id":"<id>","first_page":1,"last_page":3}'
go tool verify mcp read_chapter '{"book_id":"<id>","heading":"Section 2: Evidence"}'
go tool verify mcp search_text '{"query":"predictable reading"}'  # page 2 of the PDF

# collections and filters: make a collection in the library sidebar first
go tool verify mcp list_collections               # the collection's id, name, and book_ids
go tool verify mcp list_books '{"collection_id":<collection id>,"status":"reading"}'
go tool verify mcp list_books '{"format":"epub"}'

# an EPUB: page numbers count sections
go tool verify click button "Library"
go tool verify dialog open-file frontend/testdata/generated-reader.epub
go tool verify click button "Add Book"
go tool verify wait --in-book "h1"
go tool verify click button "Open table of contents"
go tool verify click button "Chapter 2: Active Content"
go tool verify click button "Bookmark this page"
go tool verify mcp get_current_page               # format epub, page 2, the chapter's text
go tool verify mcp get_bookmarks '{"book_id":"<epub id>"}'      # page 2 with progress

# errors
go tool verify mcp get_highlights '{"book_id":"missing"}'       # "no book has this book_id: call list_books …"
go tool verify mcp get_notes '{"book_id":"missing"}'            # the same error
go tool verify mcp read_chapter '{"book_id":"<id>","heading":"Nope"}'   # "no heading has this path …"
go tool verify mcp list_books '{"collection_id":999}'          # "no collection has this collection_id …"

# read-only: the same rows before and after the calls
go tool verify sql "select (select group_concat(updated_at) from book_reading_states), (select group_concat(last_opened_at) from books)"

# access off and on again
go tool verify open "/#settings"
go tool verify reload
go tool verify click tab "Integrations"
go tool verify click switch "Let AI agents read your library"     # off
go tool verify mcp list_books                     # error: "… turned off AI agent access …"
go tool verify click switch "Let AI agents read your library"     # on again
go tool verify mcp list_books                     # the books again
```

## Gotchas

- `mcp` runs the binary from the last `build`. After changing `internal/mcp`, `internal/books`, or `main.go`, run `doctor` and `start` again so the binary is not stale.
- The command needs a started instance (it reads the instance's data), but not a live app: the server never talks to the app, only to the database.
- Arguments must be one JSON object in single quotes. Field names are the tools' own (`first_page`, not `from_page`); unknown fields are rejected by the schema.
- A PDF's text is indexed by the frontend when the book opens, so `indexed_pages` is 0 only until the reader has loaded it. Import opens the book right away, so wait for the text layer before calling.
- The "library does not exist yet" error needs a missing database, which `start` always creates. It is covered by `internal/mcp` tests, not here.
- The PDF's page 2 starts with "Context Selection", but its outline puts it under "Section 1: Context Budgets", so that is the `heading` the tools report.
