package mcp_test

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/mcp"
	"github.com/ktsu2i/glint/internal/settings"
)

type fixture struct {
	t       *testing.T
	store   *library.Store
	session *mcpsdk.ClientSession
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	store := library.New(path)
	require.NoError(t, store.Connect())
	t.Cleanup(func() { _ = store.Close() })
	return &fixture{t: t, store: store, session: connect(t, func(ctx context.Context) (*library.Store, error) {
		return library.OpenReadOnly(ctx, path)
	})}
}

func connect(t *testing.T, open mcp.Opener) *mcpsdk.ClientSession {
	t.Helper()
	serverTransport, clientTransport := mcpsdk.NewInMemoryTransports()
	serverSession, err := mcp.New(open, "test").Connect(t.Context(), serverTransport, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = serverSession.Close() })
	client := mcpsdk.NewClient(&mcpsdk.Implementation{Name: "test-client", Version: "test"}, nil)
	session, err := client.Connect(t.Context(), clientTransport, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = session.Close() })
	return session
}

func (f *fixture) addBook(id, title, format string, pages ...library.BookSegment) {
	f.t.Helper()
	_, err := f.store.Import(f.t.Context(), id, "/books/"+title+"."+format, "hash-"+id, format, 10, time.Now())
	require.NoError(f.t, err)
	if len(pages) > 0 {
		_, err = f.store.SaveBookSegments(f.t.Context(), id, pages, pages[len(pages)-1].Ordinal, time.Now())
		require.NoError(f.t, err)
	}
}

func page(ordinal int, heading, text string) library.BookSegment {
	return library.BookSegment{
		Ordinal:     ordinal,
		Kind:        library.SegmentKindPage,
		Location:    "page:" + strconv.Itoa(ordinal),
		HeadingPath: heading,
		Text:        text,
	}
}

// call runs a tool and decodes its structured result into out. It returns the
// tool error text, or "" when the call succeeded.
func (f *fixture) call(name string, args map[string]any, out any) string {
	f.t.Helper()
	return call(f.t, f.session, name, args, out)
}

func call(t *testing.T, session *mcpsdk.ClientSession, name string, args map[string]any, out any) string {
	t.Helper()
	result, err := session.CallTool(t.Context(), &mcpsdk.CallToolParams{Name: name, Arguments: args})
	require.NoError(t, err)
	if result.IsError {
		require.Len(t, result.Content, 1)
		text, ok := result.Content[0].(*mcpsdk.TextContent)
		require.True(t, ok)
		return text.Text
	}
	if out != nil {
		raw, err := json.Marshal(result.StructuredContent)
		require.NoError(t, err)
		require.NoError(t, json.Unmarshal(raw, out))
	}
	return ""
}

type pageText struct {
	Page      int    `json:"page"`
	Heading   string `json:"heading"`
	Text      string `json:"text"`
	Truncated bool   `json:"truncated"`
}

type pagesResult struct {
	BookID       string     `json:"book_id"`
	Title        string     `json:"title"`
	Heading      string     `json:"heading"`
	FirstPage    int        `json:"first_page"`
	LastPage     int        `json:"last_page"`
	Pages        []pageText `json:"pages"`
	MissingPages []int      `json:"missing_pages"`
	NextPage     int        `json:"next_page"`
}

func pageNumbers(pages []pageText) []int {
	numbers := make([]int, len(pages))
	for i, page := range pages {
		numbers[i] = page.Page
	}
	return numbers
}

func TestServerOffersOnlyReadOnlyTools(t *testing.T) {
	f := newFixture(t)
	tools, err := f.session.ListTools(t.Context(), nil)
	require.NoError(t, err)
	names := make([]string, 0, len(tools.Tools))
	for _, tool := range tools.Tools {
		names = append(names, tool.Name)
		require.NotNil(t, tool.Annotations, tool.Name)
		assert.True(t, tool.Annotations.ReadOnlyHint, tool.Name)
	}
	assert.ElementsMatch(t, []string{
		"list_books", "list_collections", "get_current_page", "search_text", "get_table_of_contents", "read_pages",
		"read_chapter", "get_highlights", "get_notes", "get_bookmarks",
	}, names)
	assert.Contains(t, f.session.InitializeResult().Instructions, "list_books")
}

func TestListBooks(t *testing.T) {
	f := newFixture(t)
	f.addBook("pdf-1", "Guide", library.BookFormatPDF, page(1, "", "one"), page(2, "", "two"))
	f.addBook("epub-1", "Novel", library.BookFormatEPUB)
	_, err := f.store.Rename(t.Context(), "epub-1", "My Novel", time.Now())
	require.NoError(t, err)
	require.NoError(t, f.store.MarkOpened(t.Context(), "pdf-1", time.Now()))
	require.NoError(t, f.store.SaveReadingPosition(t.Context(), "pdf-1", 2, 2, "", time.Now()))

	var result struct {
		Books []struct {
			ID           string `json:"id"`
			Title        string `json:"title"`
			Format       string `json:"format"`
			PageCount    int    `json:"page_count"`
			IndexedPages int    `json:"indexed_pages"`
			LastOpenedAt string `json:"last_opened_at"`
			LastReadPage int    `json:"last_read_page"`
			Status       string `json:"status"`
		} `json:"books"`
	}
	require.Empty(t, f.call("list_books", nil, &result))
	require.Len(t, result.Books, 2)
	guide, novel := result.Books[0], result.Books[1]
	assert.Equal(t, "Guide", guide.Title)
	assert.Equal(t, library.BookFormatPDF, guide.Format)
	assert.Equal(t, 2, guide.PageCount)
	assert.Equal(t, 2, guide.IndexedPages)
	assert.NotEmpty(t, guide.LastOpenedAt)
	assert.Equal(t, 2, guide.LastReadPage)
	assert.Equal(t, "My Novel", novel.Title)
	assert.Zero(t, novel.IndexedPages)
	assert.Zero(t, novel.LastReadPage, "an unopened book has no reading position")
	assert.Equal(t, "finished", guide.Status)
	assert.Equal(t, "unread", novel.Status)
}

type bookIDs struct {
	Books []struct {
		ID string `json:"id"`
	} `json:"books"`
}

func (b bookIDs) ids() []string {
	ids := make([]string, len(b.Books))
	for i, book := range b.Books {
		ids[i] = book.ID
	}
	return ids
}

func TestListCollectionsAndFilterBooks(t *testing.T) {
	f := newFixture(t)
	ctx := t.Context()
	f.addBook("pdf-1", "Guide", library.BookFormatPDF, page(1, "", "one"), page(2, "", "two"))
	f.addBook("pdf-2", "Manual", library.BookFormatPDF)
	f.addBook("epub-1", "Novel", library.BookFormatEPUB)
	require.NoError(t, f.store.MarkOpened(ctx, "pdf-1", time.Now()))
	require.NoError(t, f.store.MarkOpened(ctx, "epub-1", time.Now()))
	work, err := f.store.CreateCollection(ctx, "Work", time.Now())
	require.NoError(t, err)
	_, err = f.store.CreateCollection(ctx, "Empty", time.Now())
	require.NoError(t, err)
	require.NoError(t, f.store.AddBookToCollection(ctx, work.ID, "pdf-2", time.Now()))
	require.NoError(t, f.store.AddBookToCollection(ctx, work.ID, "pdf-1", time.Now().Add(time.Second)))

	var collections struct {
		Collections []struct {
			ID      int64    `json:"id"`
			Name    string   `json:"name"`
			BookIDs []string `json:"book_ids"`
		} `json:"collections"`
	}
	require.Empty(t, f.call("list_collections", nil, &collections))
	require.Len(t, collections.Collections, 2)
	assert.Equal(t, work.ID, collections.Collections[0].ID)
	assert.Equal(t, "Work", collections.Collections[0].Name)
	assert.Equal(t, []string{"pdf-2", "pdf-1"}, collections.Collections[0].BookIDs)
	assert.Equal(t, "Empty", collections.Collections[1].Name)
	assert.Empty(t, collections.Collections[1].BookIDs)

	list := func(args map[string]any) []string {
		t.Helper()
		var result bookIDs
		require.Empty(t, f.call("list_books", args, &result))
		return result.ids()
	}
	assert.ElementsMatch(t, []string{"pdf-1", "pdf-2"}, list(map[string]any{"collection_id": work.ID}))
	assert.Equal(t, []string{"pdf-2"}, list(map[string]any{"collection_id": work.ID, "status": "unread"}))
	assert.Equal(t, []string{"epub-1"}, list(map[string]any{"format": "epub"}))
	assert.ElementsMatch(t, []string{"pdf-1", "epub-1"}, list(map[string]any{"status": "reading"}))
	assert.Empty(t, list(map[string]any{"collection_id": collections.Collections[1].ID}))

	assert.Contains(t, f.call("list_books", map[string]any{"collection_id": 999}, nil), "call list_collections")
	assert.Contains(t, f.call("list_books", map[string]any{"status": "done"}, nil), "status must be")
	assert.Contains(t, f.call("list_books", map[string]any{"format": "mobi"}, nil), "format must be")
}

func TestSearchTextInOneBookOrTheLibrary(t *testing.T) {
	f := newFixture(t)
	f.addBook("guide", "Guide", library.BookFormatPDF,
		page(1, "Intro", "The context builder filters."), page(2, "", "Nothing."), page(3, "", "Context builder again."))
	f.addBook("notes", "Notes", library.BookFormatPDF, page(1, "", "A context builder note."))

	type hits struct {
		Results []struct {
			BookID  string `json:"book_id"`
			Title   string `json:"title"`
			Page    int    `json:"page"`
			Heading string `json:"heading"`
			Excerpt string `json:"excerpt"`
		} `json:"results"`
	}
	var inBook hits
	require.Empty(t, f.call("search_text", map[string]any{"query": "context builder", "book_id": "guide", "limit": 1}, &inBook))
	require.Len(t, inBook.Results, 1)
	assert.Equal(t, "guide", inBook.Results[0].BookID)
	assert.Equal(t, "Guide", inBook.Results[0].Title)

	var all hits
	require.Empty(t, f.call("search_text", map[string]any{"query": "context builder"}, &all))
	require.Len(t, all.Results, 3)
	books := map[string]bool{}
	for _, hit := range all.Results {
		books[hit.BookID] = true
		assert.Contains(t, strings.ToLower(hit.Excerpt), "context builder")
	}
	assert.Equal(t, map[string]bool{"guide": true, "notes": true}, books)

	var none hits
	require.Empty(t, f.call("search_text", map[string]any{"query": "absent words"}, &none))
	assert.Empty(t, none.Results)
	assert.NotNil(t, none.Results, "an empty result is still a list")

	assert.Contains(t, f.call("search_text", map[string]any{"query": "  "}, nil), "1 to 200 characters")
	assert.Contains(t, f.call("search_text", map[string]any{"query": "  ", "book_id": "guide"}, nil), "1 to 200 characters")
	assert.Contains(t, f.call("search_text", map[string]any{"query": "context", "book_id": "missing"}, nil), "call list_books")
}

func TestTableOfContentsAndReadChapter(t *testing.T) {
	f := newFixture(t)
	f.addBook("book", "Book", library.BookFormatPDF,
		page(1, "", "cover"),
		page(2, "Chapter 1", "chapter one"),
		page(3, "Chapter 1 > Setup", "setup"),
		page(4, "Chapter 2", "chapter two"),
	)

	var contents struct {
		Headings []struct {
			Title     string `json:"title"`
			Path      string `json:"path"`
			Level     int    `json:"level"`
			FirstPage int    `json:"first_page"`
			LastPage  int    `json:"last_page"`
		} `json:"headings"`
	}
	require.Empty(t, f.call("get_table_of_contents", map[string]any{"book_id": "book"}, &contents))
	require.Len(t, contents.Headings, 3)
	assert.Equal(t, "Chapter 1 > Setup", contents.Headings[1].Path)
	assert.Equal(t, "Setup", contents.Headings[1].Title)
	assert.Equal(t, 2, contents.Headings[1].Level)
	assert.Equal(t, 2, contents.Headings[0].FirstPage)
	assert.Equal(t, 3, contents.Headings[0].LastPage)

	var chapter pagesResult
	require.Empty(t, f.call("read_chapter", map[string]any{"book_id": "book", "heading": "Chapter 1"}, &chapter))
	assert.Equal(t, "Book", chapter.Title)
	assert.Equal(t, "Chapter 1", chapter.Heading)
	assert.Equal(t, 2, chapter.FirstPage)
	assert.Equal(t, 3, chapter.LastPage)
	assert.Equal(t, []int{2, 3}, pageNumbers(chapter.Pages))
	assert.Equal(t, "setup", chapter.Pages[1].Text)
	assert.Zero(t, chapter.NextPage)

	assert.Contains(t, f.call("read_chapter", map[string]any{"book_id": "book", "heading": "Setup"}, nil), "get_table_of_contents")
	assert.Contains(t, f.call("read_chapter", map[string]any{"book_id": "missing", "heading": "Chapter 1"}, nil), "call list_books")
	assert.Contains(t, f.call("get_table_of_contents", map[string]any{"book_id": "missing"}, nil), "call list_books")
}

func TestReadChapterStopsAtTheSizeLimit(t *testing.T) {
	f := newFixture(t)
	long := strings.Repeat("a", mcp.MaxReadRunes/2+1)
	f.addBook("book", "Book", library.BookFormatPDF,
		page(1, "Long", long), page(2, "Long", long), page(3, "Long", "short"))

	var chapter pagesResult
	require.Empty(t, f.call("read_chapter", map[string]any{"book_id": "book", "heading": "Long"}, &chapter))
	assert.Equal(t, []int{1}, pageNumbers(chapter.Pages))
	assert.Equal(t, 2, chapter.NextPage)
	assert.Equal(t, 3, chapter.LastPage)
}

func TestReadPages(t *testing.T) {
	f := newFixture(t)
	f.addBook("book", "Book", library.BookFormatPDF, page(1, "Intro", "one"), page(2, "", "two"), page(4, "", "four"))

	var single pagesResult
	require.Empty(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 2}, &single))
	assert.Equal(t, "Book", single.Title)
	require.Len(t, single.Pages, 1)
	assert.Equal(t, pageText{Page: 2, Text: "two"}, single.Pages[0])

	var gap pagesResult
	require.Empty(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 1, "last_page": 99}, &gap))
	assert.Equal(t, []int{1, 2, 4}, pageNumbers(gap.Pages))
	assert.Equal(t, "Intro", gap.Pages[0].Heading)
	assert.Equal(t, []int{3}, gap.MissingPages, "the range is cut at the page count")
	assert.Zero(t, gap.NextPage)

	assert.Contains(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 0}, nil), "first_page must be at least 1")
	assert.Contains(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 3, "last_page": 2}, nil), "first_page must be at least 1")
	assert.Contains(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 5}, nil), "the book has 4 pages")
	assert.Contains(t, f.call("read_pages", map[string]any{"book_id": "missing", "first_page": 1}, nil), "call list_books")
}

func TestReadPagesLimitsPagesAndSize(t *testing.T) {
	f := newFixture(t)
	pages := make([]library.BookSegment, 0, mcp.MaxPagesPerRead+5)
	for ordinal := 1; ordinal <= mcp.MaxPagesPerRead+5; ordinal++ {
		pages = append(pages, page(ordinal, "", "page "+strconv.Itoa(ordinal)))
	}
	f.addBook("many", "Many", library.BookFormatPDF, pages...)
	var capped pagesResult
	require.Empty(t, f.call("read_pages", map[string]any{"book_id": "many", "first_page": 1, "last_page": 100}, &capped))
	assert.Len(t, capped.Pages, mcp.MaxPagesPerRead)
	assert.Equal(t, mcp.MaxPagesPerRead+1, capped.NextPage)

	huge := strings.Repeat("あ", mcp.MaxReadRunes+10)
	half := strings.Repeat("b", mcp.MaxReadRunes/2+1)
	f.addBook("large", "Large", library.BookFormatPDF, page(1, "", huge), page(2, "", half), page(3, "", half))

	var cut pagesResult
	require.Empty(t, f.call("read_pages", map[string]any{"book_id": "large", "first_page": 1, "last_page": 3}, &cut))
	require.Len(t, cut.Pages, 1)
	assert.True(t, cut.Pages[0].Truncated)
	assert.Len(t, []rune(cut.Pages[0].Text), mcp.MaxReadRunes)
	assert.Equal(t, 2, cut.NextPage)
	assert.Empty(t, cut.MissingPages, "pages after the stop are not reported missing")

	var stopped pagesResult
	require.Empty(t, f.call("read_pages", map[string]any{"book_id": "large", "first_page": 2, "last_page": 3}, &stopped))
	assert.Equal(t, []int{2}, pageNumbers(stopped.Pages))
	assert.Equal(t, 3, stopped.NextPage)
}

func TestReadPagesOfABookNotOpenedYet(t *testing.T) {
	f := newFixture(t)
	f.addBook("new", "New", library.BookFormatPDF)
	var result pagesResult
	require.Empty(t, f.call("read_pages", map[string]any{"book_id": "new", "first_page": 1, "last_page": 2}, &result))
	assert.Empty(t, result.Pages)
	assert.Equal(t, []int{1, 2}, result.MissingPages)
}

func TestHighlightsAndBookmarks(t *testing.T) {
	f := newFixture(t)
	f.addBook("pdf", "Guide", library.BookFormatPDF)
	f.addBook("epub", "Novel", library.BookFormatEPUB)
	_, err := f.store.SaveHighlight(t.Context(), "pdf", library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  3,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.1, Width: 0.5, Height: 0.05}},
		},
		PageCount: 10,
		Color:     "yellow",
		Text:      "pdf passage",
	}, time.Now())
	require.NoError(t, err)
	_, err = f.store.UpdateHighlightNote(t.Context(), "pdf", 1, "pdf note")
	require.NoError(t, err)
	_, err = f.store.SaveHighlight(t.Context(), "epub", library.NewHighlight{
		Location:  library.EPUBHighlightLocation{Section: 2, CFI: "epubcfi(/6/4!/4/2)"},
		PageCount: 5,
		Color:     "pink",
		Text:      "epub passage",
	}, time.Now())
	require.NoError(t, err)
	_, err = f.store.SaveBookmark(t.Context(), "pdf", library.NewBookmark{
		Location: library.PDFBookmarkLocation{Page: 7}, PageCount: 10,
	}, time.Now())
	require.NoError(t, err)
	_, err = f.store.SaveBookmark(t.Context(), "epub", library.NewBookmark{
		Location:  library.EPUBBookmarkLocation{Section: 3, CFI: "epubcfi(/6/6!/4/2)", Progress: 0.5},
		PageCount: 5,
	}, time.Now())
	require.NoError(t, err)

	type highlights struct {
		Highlights []struct {
			Page      int    `json:"page"`
			Color     string `json:"color"`
			Text      string `json:"text"`
			Note      string `json:"note"`
			CreatedAt string `json:"created_at"`
		} `json:"highlights"`
	}
	for _, tc := range []struct {
		bookID, color, text, note string
		page                      int
	}{{"pdf", "yellow", "pdf passage", "pdf note", 3}, {"epub", "pink", "epub passage", "", 2}} {
		var result highlights
		require.Empty(t, f.call("get_highlights", map[string]any{"book_id": tc.bookID}, &result))
		require.Len(t, result.Highlights, 1)
		assert.Equal(t, tc.page, result.Highlights[0].Page)
		assert.Equal(t, tc.color, result.Highlights[0].Color)
		assert.Equal(t, tc.text, result.Highlights[0].Text)
		assert.Equal(t, tc.note, result.Highlights[0].Note)
		assert.NotEmpty(t, result.Highlights[0].CreatedAt)
	}

	type bookmarks struct {
		Bookmarks []struct {
			Page     int     `json:"page"`
			Progress float64 `json:"progress"`
		} `json:"bookmarks"`
	}
	var pdfMarks, epubMarks bookmarks
	require.Empty(t, f.call("get_bookmarks", map[string]any{"book_id": "pdf"}, &pdfMarks))
	require.Len(t, pdfMarks.Bookmarks, 1)
	assert.Equal(t, 7, pdfMarks.Bookmarks[0].Page)
	assert.Zero(t, pdfMarks.Bookmarks[0].Progress)
	require.Empty(t, f.call("get_bookmarks", map[string]any{"book_id": "epub"}, &epubMarks))
	require.Len(t, epubMarks.Bookmarks, 1)
	assert.Equal(t, 3, epubMarks.Bookmarks[0].Page)
	assert.InDelta(t, 0.5, epubMarks.Bookmarks[0].Progress, 1e-9)

	assert.Contains(t, f.call("get_highlights", map[string]any{"book_id": "missing"}, nil), "call list_books")
	assert.Contains(t, f.call("get_bookmarks", map[string]any{"book_id": "missing"}, nil), "call list_books")
}

func TestNotes(t *testing.T) {
	f := newFixture(t)
	f.addBook("pdf", "Guide", library.BookFormatPDF)
	f.addBook("epub", "Novel", library.BookFormatEPUB)
	f.addBook("bare", "Bare", library.BookFormatPDF)
	pdf := library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  3,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.1, Width: 0.5, Height: 0.05}},
		},
		PageCount: 10,
		Color:     "yellow",
		Text:      "pdf passage",
	}
	noted, err := f.store.SaveHighlight(t.Context(), "pdf", pdf, time.Now())
	require.NoError(t, err)
	_, err = f.store.UpdateHighlightNote(t.Context(), "pdf", noted.ID, "pdf note")
	require.NoError(t, err)
	_, err = f.store.SaveHighlight(t.Context(), "pdf", pdf, time.Now())
	require.NoError(t, err)
	epub, err := f.store.SaveHighlight(t.Context(), "epub", library.NewHighlight{
		Location:  library.EPUBHighlightLocation{Section: 2, CFI: "epubcfi(/6/4!/4/2)"},
		PageCount: 5,
		Color:     "pink",
		Text:      "epub passage",
	}, time.Now())
	require.NoError(t, err)
	_, err = f.store.UpdateHighlightNote(t.Context(), "epub", epub.ID, "epub note")
	require.NoError(t, err)

	type notes struct {
		Notes []struct {
			BookID    string `json:"book_id"`
			Title     string `json:"title"`
			Page      int    `json:"page"`
			Color     string `json:"color"`
			Text      string `json:"text"`
			Note      string `json:"note"`
			CreatedAt string `json:"created_at"`
		} `json:"notes"`
	}
	var all notes
	require.Empty(t, f.call("get_notes", nil, &all))
	require.Len(t, all.Notes, 2, "highlights without a note are left out")
	assert.Equal(t, "epub", all.Notes[0].BookID, "newest first")
	assert.Equal(t, "Novel", all.Notes[0].Title)
	assert.Equal(t, 2, all.Notes[0].Page)
	assert.Equal(t, "pink", all.Notes[0].Color)
	assert.Equal(t, "epub passage", all.Notes[0].Text)
	assert.Equal(t, "epub note", all.Notes[0].Note)
	assert.NotEmpty(t, all.Notes[0].CreatedAt)
	assert.Equal(t, "pdf", all.Notes[1].BookID)
	assert.Equal(t, "Guide", all.Notes[1].Title)
	assert.Equal(t, 3, all.Notes[1].Page)
	assert.Equal(t, "pdf note", all.Notes[1].Note)

	var one notes
	require.Empty(t, f.call("get_notes", map[string]any{"book_id": "pdf"}, &one))
	require.Len(t, one.Notes, 1)
	assert.Equal(t, "pdf note", one.Notes[0].Note)

	var limited notes
	require.Empty(t, f.call("get_notes", map[string]any{"limit": 1}, &limited))
	require.Len(t, limited.Notes, 1)
	assert.Equal(t, "epub note", limited.Notes[0].Note)

	var none notes
	require.Empty(t, f.call("get_notes", map[string]any{"book_id": "bare"}, &none))
	assert.Empty(t, none.Notes)
	assert.Contains(t, f.call("get_notes", map[string]any{"book_id": "missing"}, nil), "call list_books")
}

func TestToolsExplainLibraryProblems(t *testing.T) {
	missing := connect(t, func(ctx context.Context) (*library.Store, error) {
		return library.OpenReadOnly(ctx, filepath.Join(t.TempDir(), "library.sqlite3"))
	})
	assert.Contains(t, call(t, missing, "list_books", nil, nil), "ask the user to open Glint and add a book")

	outdated := connect(t, func(context.Context) (*library.Store, error) {
		return nil, library.ErrLibrarySchemaMismatch
	})
	assert.Contains(t, call(t, outdated, "list_books", nil, nil), "different version of Glint")

	broken := connect(t, func(context.Context) (*library.Store, error) {
		return nil, errors.New("disk on fire")
	})
	assert.Contains(t, call(t, broken, "list_books", nil, nil), "disk on fire")
}

func TestGetCurrentPage(t *testing.T) {
	f := newFixture(t)
	type current struct {
		BookID       string `json:"book_id"`
		Title        string `json:"title"`
		Format       string `json:"format"`
		Page         int    `json:"page"`
		PageCount    int    `json:"page_count"`
		LastOpenedAt string `json:"last_opened_at"`
		Heading      string `json:"heading"`
		Text         string `json:"text"`
		Indexed      bool   `json:"indexed"`
		Truncated    bool   `json:"truncated"`
	}
	assert.Contains(t, f.call("get_current_page", nil, nil), "has not opened a book")

	f.addBook("older", "Older", library.BookFormatPDF, page(1, "", "older one"), page(2, "", "older two"))
	f.addBook("newer", "Newer", library.BookFormatEPUB,
		page(1, "", "first section"), page(2, "Chapter 2", "second section"), page(3, "", "third"))
	opened := time.Now()
	require.NoError(t, f.store.MarkOpened(t.Context(), "older", opened))
	require.NoError(t, f.store.MarkOpened(t.Context(), "newer", opened.Add(time.Minute)))
	require.NoError(t, f.store.SaveReadingPosition(t.Context(), "newer", 2, 3, "epubcfi(/6/4!/4/2)", time.Now()))

	var latest current
	require.Empty(t, f.call("get_current_page", nil, &latest))
	assert.Equal(t, "newer", latest.BookID)
	assert.Equal(t, "Newer", latest.Title)
	assert.Equal(t, library.BookFormatEPUB, latest.Format)
	assert.Equal(t, 2, latest.Page)
	assert.Equal(t, 3, latest.PageCount)
	assert.NotEmpty(t, latest.LastOpenedAt)
	assert.Equal(t, "Chapter 2", latest.Heading)
	assert.Equal(t, "second section", latest.Text)
	assert.True(t, latest.Indexed)
	assert.False(t, latest.Truncated)

	var chosen current
	require.Empty(t, f.call("get_current_page", map[string]any{"book_id": "older"}, &chosen))
	assert.Equal(t, "older", chosen.BookID)
	assert.Equal(t, 1, chosen.Page, "a book without a saved position starts on page 1")
	assert.Equal(t, "older one", chosen.Text)

	f.addBook("unindexed", "Unindexed", library.BookFormatPDF)
	var empty current
	require.Empty(t, f.call("get_current_page", map[string]any{"book_id": "unindexed"}, &empty))
	assert.False(t, empty.Indexed)
	assert.Empty(t, empty.Text)

	f.addBook("huge", "Huge", library.BookFormatPDF, page(1, "", strings.Repeat("x", mcp.MaxReadRunes+1)))
	var huge current
	require.Empty(t, f.call("get_current_page", map[string]any{"book_id": "huge"}, &huge))
	assert.True(t, huge.Truncated)
	assert.Len(t, huge.Text, mcp.MaxReadRunes)

	assert.Contains(t, f.call("get_current_page", map[string]any{"book_id": "missing"}, nil), "call list_books")
}

func TestToolsRespectTheAccessSetting(t *testing.T) {
	f := newFixture(t)
	f.addBook("book", "Book", library.BookFormatPDF, page(1, "", "text"))
	manager := settings.NewManager(f.store)

	_, err := manager.SaveMCP(t.Context(), settings.MCPSettings{Enabled: false})
	require.NoError(t, err)
	assert.Contains(t, f.call("list_books", nil, nil), "turned off AI agent access")
	assert.Contains(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 1}, nil), "turned off AI agent access")

	_, err = manager.SaveMCP(t.Context(), settings.MCPSettings{Enabled: true})
	require.NoError(t, err)
	assert.Empty(t, f.call("list_books", nil, nil), "turning access back on takes effect on the next call")

	require.NoError(t, f.store.SaveSetting(t.Context(), "mcp.enabled", "garbage"))
	assert.Contains(t, f.call("list_books", nil, nil), "invalid saved MCP setting")
}
