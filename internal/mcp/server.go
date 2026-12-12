// Package mcp exposes the library to MCP clients. Every tool is read-only:
// each call opens the library database read-only and never changes books,
// highlights, bookmarks, or reading state.
package mcp

import (
	"context"
	"errors"
	"fmt"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/settings"
)

var errDisabled = errors.New("the user turned off AI agent access in Glint's settings: ask them to turn it on in Glint > Settings > MCP if they want you to read their books")

const instructions = `Glint is the user's local PDF and EPUB library. These tools read it; none of them change anything.

- Start with list_books to find a book_id, or get_current_page for what the user is reading now.
- The user groups books into collections. list_collections lists them; list_books takes a collection_id, a reading status, and a format to narrow the list.
- A "page" is a PDF page. In an EPUB it is a section (one file of the book in reading order), so page numbers in an EPUB count sections.
- Text is available once Glint has indexed the book. If pages are missing, ask the user to open the book in Glint.
- To read a chapter, call get_table_of_contents and pass a heading path from it to read_chapter. Not every PDF has an outline; when the contents are empty, use search_text and read_pages instead.
- The user writes notes on highlights. get_notes lists them across the library; get_highlights lists every highlight of one book, with or without a note.
- Long reads stop at a size limit. When a result has next_page, continue with read_pages from that page.`

// Opener opens the library for one tool call. The store is closed after the call,
// so each call sees the library as the app last saved it.
type Opener func(ctx context.Context) (*library.Store, error)

// New returns an MCP server whose tools read the library opened by open.
func New(open Opener, version string) *mcpsdk.Server {
	server := mcpsdk.NewServer(
		&mcpsdk.Implementation{Name: "glint", Title: "Glint", Version: version},
		&mcpsdk.ServerOptions{Instructions: instructions},
	)
	addTool(server, open, "list_books", "List books",
		"List the books in the user's Glint library with their IDs, formats, page counts, reading status, and how many pages are indexed. Pass collection_id, status, or format to list only the matching books.",
		listBooks)
	addTool(server, open, "list_collections", "List collections",
		"List the collections the user grouped their books into, with the IDs of the books in each. Pass a collection's ID to list_books for its books.",
		listCollections)
	addTool(server, open, "get_current_page", "Get current page",
		"Get the page the user is reading and its text. Without book_id it uses the book the user opened most recently in Glint. Glint saves the page as the user turns pages.",
		currentPage)
	addTool(server, open, "search_text", "Search text",
		"Search the text of one book, or of the whole library when book_id is omitted. Every word must appear on the page. Returns pages with short excerpts.",
		searchText)
	addTool(server, open, "get_table_of_contents", "Get table of contents",
		"List the headings of a book with the pages each one covers. Pass a heading path to read_chapter.",
		tableOfContents)
	addTool(server, open, "read_pages", "Read pages",
		fmt.Sprintf("Read the text of a page range of a book, at most %d pages per call.", maxPagesPerRead),
		readPages)
	addTool(server, open, "read_chapter", "Read chapter",
		"Read the text under a heading from get_table_of_contents, including its subheadings.",
		readChapter)
	addTool(server, open, "get_highlights", "Get highlights",
		"List the passages the user highlighted in a book, with their page, color, and the user's note on each.",
		highlights)
	addTool(server, open, "get_notes", "Get notes",
		"List the notes the user wrote on highlights, newest first, with the highlighted passage and its book and page. Without book_id it lists notes from the whole library.",
		notes)
	addTool(server, open, "get_bookmarks", "Get bookmarks",
		"List the pages the user bookmarked in a book.",
		bookmarks)
	return server
}

func addTool[In, Out any](
	server *mcpsdk.Server,
	open Opener,
	name, title, description string,
	handler func(context.Context, *books.Reader, In) (Out, error),
) {
	tool := &mcpsdk.Tool{
		Name:        name,
		Title:       title,
		Description: description,
		Annotations: &mcpsdk.ToolAnnotations{Title: title, ReadOnlyHint: true, OpenWorldHint: new(false)},
	}
	mcpsdk.AddTool(server, tool, func(ctx context.Context, _ *mcpsdk.CallToolRequest, input In) (*mcpsdk.CallToolResult, Out, error) {
		var output Out
		store, err := open(ctx)
		if err != nil {
			return nil, output, toolError(err)
		}
		defer func() { _ = store.Close() }()
		access, err := settings.NewManager(store).GetMCP(ctx)
		if err != nil {
			return nil, output, err
		}
		if !access.Enabled {
			return nil, output, errDisabled
		}
		output, err = handler(ctx, books.NewReader(store), input)
		if err != nil {
			return nil, output, toolError(err)
		}
		return nil, output, nil
	})
}

// toolError rewrites errors the model can act on as instructions for it.
func toolError(err error) error {
	switch {
	case errors.Is(err, library.ErrLibraryNotFound):
		return errors.New("the Glint library does not exist yet: ask the user to open Glint and add a book")
	case errors.Is(err, library.ErrLibrarySchemaMismatch):
		return errors.New("the Glint library was saved by a different version of Glint: ask the user to open Glint once, then try again")
	case errors.Is(err, library.ErrBookNotFound):
		return errors.New("no book has this book_id: call list_books for the IDs")
	case errors.Is(err, books.ErrNoOpenedBook):
		return errors.New("the user has not opened a book in Glint yet: call list_books, or ask the user which book they mean")
	case errors.Is(err, books.ErrChapterNotFound):
		return errors.New("no heading has this path: call get_table_of_contents and pass one of its paths exactly")
	case errors.Is(err, library.ErrCollectionNotFound):
		return errors.New("no collection has this collection_id: call list_collections for the IDs")
	case errors.Is(err, books.ErrInvalidShelfFilter):
		return errors.New("status must be unread, reading, or finished, and format must be pdf or epub")
	case errors.Is(err, library.ErrInvalidBookSearchQuery):
		return errors.New("the query must have 1 to 200 characters and at most 12 words")
	default:
		return err
	}
}
