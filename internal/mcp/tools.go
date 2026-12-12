package mcp

import (
	"context"
	"errors"
	"fmt"
	"unicode/utf8"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

const (
	maxPagesPerRead = 20
	// maxReadRunes keeps one read well inside a model's context window.
	maxReadRunes            = 40_000
	defaultBookSearchLimit  = 20
	maxBookSearchLimit      = 50
	librarySearchPagesLimit = 3
	defaultLibraryBooks     = 20
	maxLibraryBooks         = 50
	defaultNotes            = 50
	maxNotes                = 200
)

var errInvalidPageRange = errors.New("first_page must be at least 1 and last_page must not be before first_page")

type bookInput struct {
	BookID string `json:"book_id" jsonschema:"the book ID from list_books"`
}

type bookSummary struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Format string `json:"format" jsonschema:"pdf or epub"`
	// PageCount is 0 until Glint has opened the book once.
	PageCount    int    `json:"page_count" jsonschema:"pages of a PDF or sections of an EPUB; 0 if not known yet"`
	IndexedPages int    `json:"indexed_pages" jsonschema:"pages whose text can be searched and read"`
	LastOpenedAt string `json:"last_opened_at,omitempty"`
	LastReadPage int    `json:"last_read_page,omitempty" jsonschema:"the page the user was last reading"`
	Status       string `json:"status" jsonschema:"unread (never opened), reading, or finished (read to the last page)"`
}

type listBooksInput struct {
	CollectionID int64  `json:"collection_id,omitempty" jsonschema:"list only the books in this collection, an ID from list_collections"`
	Status       string `json:"status,omitempty" jsonschema:"list only books with this status: unread, reading, or finished"`
	Format       string `json:"format,omitempty" jsonschema:"list only books of this format: pdf or epub"`
}

type listBooksOutput struct {
	Books []bookSummary `json:"books"`
}

func listBooks(ctx context.Context, reader *books.Reader, input listBooksInput) (listBooksOutput, error) {
	shelf, err := reader.List(ctx, books.ShelfFilter{
		CollectionID: input.CollectionID,
		Status:       books.ReadingStatus(input.Status),
		Format:       input.Format,
	})
	if err != nil {
		return listBooksOutput{}, err
	}
	output := listBooksOutput{Books: make([]bookSummary, len(shelf))}
	for i, book := range shelf {
		summary := bookSummary{
			ID:           book.ID,
			Title:        book.Display(),
			Format:       book.Format,
			PageCount:    book.PageCount,
			IndexedPages: book.IndexedSegments,
			LastOpenedAt: book.LastOpenedAt,
			Status:       string(book.Status),
		}
		if book.LastOpenedAt != "" {
			summary.LastReadPage = book.LastPage
		}
		output.Books[i] = summary
	}
	return output, nil
}

type collection struct {
	ID      int64    `json:"id"`
	Name    string   `json:"name"`
	BookIDs []string `json:"book_ids" jsonschema:"the books in the collection, in the order the user added them"`
}

type collectionsOutput struct {
	Collections []collection `json:"collections"`
}

func listCollections(ctx context.Context, reader *books.Reader, _ struct{}) (collectionsOutput, error) {
	saved, err := reader.Collections(ctx)
	if err != nil {
		return collectionsOutput{}, err
	}
	output := collectionsOutput{Collections: make([]collection, len(saved))}
	for i, entry := range saved {
		output.Collections[i] = collection{ID: entry.ID, Name: entry.Name, BookIDs: entry.BookIDs}
	}
	return output, nil
}

type currentPageInput struct {
	BookID string `json:"book_id,omitempty" jsonschema:"a book ID from list_books; omit for the book the user opened most recently"`
}

type currentPageOutput struct {
	BookID       string `json:"book_id"`
	Title        string `json:"title"`
	Format       string `json:"format"`
	Page         int    `json:"page" jsonschema:"the page the user is on (an EPUB section); in a two-page spread the next page is also visible"`
	PageCount    int    `json:"page_count"`
	LastOpenedAt string `json:"last_opened_at,omitempty"`
	Heading      string `json:"heading,omitempty"`
	Text         string `json:"text"`
	Indexed      bool   `json:"indexed" jsonschema:"false when Glint has not indexed this page yet, so text is empty"`
	Truncated    bool   `json:"truncated,omitempty" jsonschema:"the page was longer than one read allows; use read_pages for the rest of the book"`
}

func currentPage(ctx context.Context, reader *books.Reader, input currentPageInput) (currentPageOutput, error) {
	var book library.Book
	var err error
	if input.BookID == "" {
		book, err = reader.LastOpened(ctx)
	} else {
		book, err = reader.Book(ctx, input.BookID)
	}
	if err != nil {
		return currentPageOutput{}, err
	}
	output := currentPageOutput{
		BookID:       book.ID,
		Title:        book.Display(),
		Format:       book.Format,
		Page:         book.LastPage,
		PageCount:    book.PageCount,
		LastOpenedAt: book.LastOpenedAt,
	}
	segments, err := reader.Segments(ctx, book.ID, book.LastPage, book.LastPage)
	if err != nil {
		return currentPageOutput{}, err
	}
	if pages, _ := takePages(segments); len(pages) == 1 {
		output.Heading = pages[0].Heading
		output.Text = pages[0].Text
		output.Truncated = pages[0].Truncated
		output.Indexed = true
	}
	return output, nil
}

type searchInput struct {
	Query  string `json:"query" jsonschema:"words to find; every word must appear on the page"`
	BookID string `json:"book_id,omitempty" jsonschema:"search only this book; omit to search the whole library"`
	Limit  int    `json:"limit,omitempty" jsonschema:"maximum pages (one book) or books (whole library) to return"`
}

type searchHit struct {
	BookID     string `json:"book_id"`
	Title      string `json:"title"`
	Page       int    `json:"page"`
	Heading    string `json:"heading,omitempty"`
	Excerpt    string `json:"excerpt"`
	MatchCount int    `json:"match_count"`
}

type searchOutput struct {
	Results []searchHit `json:"results"`
}

func searchText(ctx context.Context, reader *books.Reader, input searchInput) (searchOutput, error) {
	output := searchOutput{Results: make([]searchHit, 0)}
	if input.BookID != "" {
		book, err := reader.Book(ctx, input.BookID)
		if err != nil {
			return searchOutput{}, err
		}
		results, err := reader.SearchBook(ctx, book.ID, input.Query, clampLimit(input.Limit, defaultBookSearchLimit, maxBookSearchLimit))
		if err != nil {
			return searchOutput{}, err
		}
		for _, result := range results {
			output.Results = append(output.Results, hitOf(book, result))
		}
		return output, nil
	}
	hits, err := reader.SearchLibrary(ctx, input.Query, librarySearchPagesLimit, clampLimit(input.Limit, defaultLibraryBooks, maxLibraryBooks))
	if err != nil {
		return searchOutput{}, err
	}
	for _, hit := range hits {
		for _, result := range hit.Segments {
			output.Results = append(output.Results, hitOf(hit.Book, result))
		}
	}
	return output, nil
}

func hitOf(book library.Book, result library.SegmentSearchResult) searchHit {
	return searchHit{
		BookID:     book.ID,
		Title:      book.Display(),
		Page:       result.Ordinal,
		Heading:    result.HeadingPath,
		Excerpt:    result.Excerpt,
		MatchCount: result.MatchCount,
	}
}

func clampLimit(limit, fallback, ceiling int) int {
	if limit < 1 {
		return fallback
	}
	return min(limit, ceiling)
}

type heading struct {
	Title     string `json:"title"`
	Path      string `json:"path" jsonschema:"pass this to read_chapter"`
	Level     int    `json:"level"`
	FirstPage int    `json:"first_page"`
	LastPage  int    `json:"last_page"`
}

type contentsOutput struct {
	Headings []heading `json:"headings"`
}

func tableOfContents(ctx context.Context, reader *books.Reader, input bookInput) (contentsOutput, error) {
	contents, err := reader.Contents(ctx, input.BookID)
	if err != nil {
		return contentsOutput{}, err
	}
	output := contentsOutput{Headings: make([]heading, len(contents))}
	for i, entry := range contents {
		output.Headings[i] = heading{
			Title:     entry.Title,
			Path:      entry.Path,
			Level:     entry.Level,
			FirstPage: entry.FirstSegment,
			LastPage:  entry.LastSegment,
		}
	}
	return output, nil
}

type pageText struct {
	Page      int    `json:"page"`
	Heading   string `json:"heading,omitempty"`
	Text      string `json:"text"`
	Truncated bool   `json:"truncated,omitempty" jsonschema:"the page was longer than one read allows"`
}

type readPagesInput struct {
	BookID    string `json:"book_id" jsonschema:"the book ID from list_books"`
	FirstPage int    `json:"first_page" jsonschema:"the first page to read, from 1"`
	LastPage  int    `json:"last_page,omitempty" jsonschema:"the last page to read; defaults to first_page"`
}

type readPagesOutput struct {
	BookID       string     `json:"book_id"`
	Title        string     `json:"title"`
	Pages        []pageText `json:"pages"`
	MissingPages []int      `json:"missing_pages,omitempty" jsonschema:"pages in the range that Glint has not indexed yet"`
	NextPage     int        `json:"next_page,omitempty" jsonschema:"the read stopped at the size limit; continue from this page"`
}

func readPages(ctx context.Context, reader *books.Reader, input readPagesInput) (readPagesOutput, error) {
	first, last := input.FirstPage, input.LastPage
	if last == 0 {
		last = first
	}
	if first < 1 || last < first {
		return readPagesOutput{}, errInvalidPageRange
	}
	book, err := reader.Book(ctx, input.BookID)
	if err != nil {
		return readPagesOutput{}, err
	}
	if book.PageCount > 0 {
		if first > book.PageCount {
			return readPagesOutput{}, fmt.Errorf("the book has %d pages", book.PageCount)
		}
		last = min(last, book.PageCount)
	}
	next := 0
	if last-first+1 > maxPagesPerRead {
		last = first + maxPagesPerRead - 1
		next = last + 1
	}
	segments, err := reader.Segments(ctx, book.ID, first, last)
	if err != nil {
		return readPagesOutput{}, err
	}
	pages, stoppedAt := takePages(segments)
	if stoppedAt > 0 {
		last = stoppedAt - 1
		next = stoppedAt
	}
	output := readPagesOutput{BookID: book.ID, Title: book.Display(), Pages: pages, NextPage: next}
	read := make(map[int]bool, len(pages))
	for _, page := range pages {
		read[page.Page] = true
	}
	for page := first; page <= last; page++ {
		if !read[page] {
			output.MissingPages = append(output.MissingPages, page)
		}
	}
	return output, nil
}

type readChapterInput struct {
	BookID  string `json:"book_id" jsonschema:"the book ID from list_books"`
	Heading string `json:"heading" jsonschema:"a heading path from get_table_of_contents"`
}

type readChapterOutput struct {
	BookID    string     `json:"book_id"`
	Title     string     `json:"title"`
	Heading   string     `json:"heading"`
	FirstPage int        `json:"first_page"`
	LastPage  int        `json:"last_page"`
	Pages     []pageText `json:"pages"`
	NextPage  int        `json:"next_page,omitempty" jsonschema:"the read stopped at the size limit; continue with read_pages from this page to last_page"`
}

func readChapter(ctx context.Context, reader *books.Reader, input readChapterInput) (readChapterOutput, error) {
	book, err := reader.Book(ctx, input.BookID)
	if err != nil {
		return readChapterOutput{}, err
	}
	chapter, segments, err := reader.Chapter(ctx, book.ID, input.Heading)
	if err != nil {
		return readChapterOutput{}, err
	}
	pages, next := takePages(segments)
	return readChapterOutput{
		BookID:    book.ID,
		Title:     book.Display(),
		Heading:   chapter.Path,
		FirstPage: chapter.FirstSegment,
		LastPage:  chapter.LastSegment,
		Pages:     pages,
		NextPage:  next,
	}, nil
}

// takePages returns segments in order until they reach maxReadRunes, and the
// ordinal of the first segment left out (0 when all fit). A first segment that
// is longer than the limit on its own is cut.
func takePages(segments []library.BookSegment) ([]pageText, int) {
	pages := make([]pageText, 0, len(segments))
	used := 0
	for _, segment := range segments {
		length := utf8.RuneCountInString(segment.Text)
		page := pageText{Page: segment.Ordinal, Heading: segment.HeadingPath, Text: segment.Text}
		if used+length > maxReadRunes {
			if len(pages) > 0 {
				return pages, segment.Ordinal
			}
			page.Text = string([]rune(segment.Text)[:maxReadRunes])
			page.Truncated = true
			length = maxReadRunes
		}
		pages = append(pages, page)
		used += length
	}
	return pages, 0
}

type highlight struct {
	Page      int    `json:"page"`
	Color     string `json:"color"`
	Text      string `json:"text"`
	Note      string `json:"note,omitempty" jsonschema:"the reader's note on the highlight, if any"`
	CreatedAt string `json:"created_at"`
}

type highlightsOutput struct {
	Highlights []highlight `json:"highlights"`
}

func highlights(ctx context.Context, reader *books.Reader, input bookInput) (highlightsOutput, error) {
	saved, err := reader.Highlights(ctx, input.BookID)
	if err != nil {
		return highlightsOutput{}, err
	}
	output := highlightsOutput{Highlights: make([]highlight, len(saved))}
	for i, entry := range saved {
		output.Highlights[i] = highlight{
			Page:      highlightPage(entry.Location),
			Color:     entry.Color,
			Text:      entry.Text,
			Note:      entry.Note,
			CreatedAt: entry.CreatedAt,
		}
	}
	return output, nil
}

type notesInput struct {
	BookID string `json:"book_id,omitempty" jsonschema:"list only the notes in this book; omit for the whole library"`
	Limit  int    `json:"limit,omitempty" jsonschema:"maximum notes to return"`
}

type note struct {
	BookID    string `json:"book_id"`
	Title     string `json:"title"`
	Page      int    `json:"page"`
	Color     string `json:"color"`
	Text      string `json:"text" jsonschema:"the highlighted passage the note is on"`
	Note      string `json:"note"`
	CreatedAt string `json:"created_at" jsonschema:"when the passage was highlighted"`
}

type notesOutput struct {
	Notes []note `json:"notes"`
}

func notes(ctx context.Context, reader *books.Reader, input notesInput) (notesOutput, error) {
	saved, err := reader.Notes(ctx, input.BookID, clampLimit(input.Limit, defaultNotes, maxNotes))
	if err != nil {
		return notesOutput{}, err
	}
	output := notesOutput{Notes: make([]note, len(saved))}
	for i, entry := range saved {
		output.Notes[i] = note{
			BookID:    entry.Book.ID,
			Title:     entry.Book.Display(),
			Page:      highlightPage(entry.Highlight.Location),
			Color:     entry.Highlight.Color,
			Text:      entry.Highlight.Text,
			Note:      entry.Highlight.Note,
			CreatedAt: entry.Highlight.CreatedAt,
		}
	}
	return output, nil
}

func highlightPage(location library.HighlightLocation) int {
	switch location := location.(type) {
	case library.PDFHighlightLocation:
		return location.Page
	case library.EPUBHighlightLocation:
		return location.Section
	default:
		return 0
	}
}

type bookmark struct {
	Page      int     `json:"page"`
	Progress  float64 `json:"progress,omitempty" jsonschema:"EPUB only: position in the whole book from 0 to 1"`
	CreatedAt string  `json:"created_at"`
}

type bookmarksOutput struct {
	Bookmarks []bookmark `json:"bookmarks"`
}

func bookmarks(ctx context.Context, reader *books.Reader, input bookInput) (bookmarksOutput, error) {
	saved, err := reader.Bookmarks(ctx, input.BookID)
	if err != nil {
		return bookmarksOutput{}, err
	}
	output := bookmarksOutput{Bookmarks: make([]bookmark, len(saved))}
	for i, entry := range saved {
		mark := bookmark{CreatedAt: entry.CreatedAt}
		switch location := entry.Location.(type) {
		case library.PDFBookmarkLocation:
			mark.Page = location.Page
		case library.EPUBBookmarkLocation:
			mark.Page = location.Section
			mark.Progress = location.Progress
		}
		output.Bookmarks[i] = mark
	}
	return output, nil
}
