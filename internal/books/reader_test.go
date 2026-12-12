package books_test

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

func (h *harness) reader() *books.Reader {
	h.t.Helper()
	store, err := library.OpenReadOnly(h.t.Context(), filepath.Join(h.dataDir, "library.sqlite3"))
	require.NoError(h.t, err)
	h.t.Cleanup(func() { _ = store.Close() })
	return books.NewReader(store)
}

func headedSegment(pageNumber int, headingPath, text string) library.BookSegment {
	segment := pdfSegment(pageNumber, text)
	segment.Kind = library.SegmentKindPage
	segment.HeadingPath = headingPath
	return segment
}

func TestReaderListsBooksWithIndexedSegments(t *testing.T) {
	h := newHarness(t)
	indexed := h.importBook(h.writePDF("Indexed.pdf", "%PDF-1.7\nindexed"))
	h.saveSegments(indexed.Book.ID, 3, pdfSegment(1, "one"), pdfSegment(2, "two"))
	h.importBook(h.writePDF("Empty.pdf", "%PDF-1.7\nempty"))

	shelf, err := h.reader().List(t.Context(), books.ShelfFilter{})
	require.NoError(t, err)
	require.Len(t, shelf, 2)
	counts := map[string]int{}
	for _, book := range shelf {
		counts[book.Title] = book.IndexedSegments
	}
	assert.Equal(t, map[string]int{"Indexed": 2, "Empty": 0}, counts)
}

func TestReaderFiltersTheShelf(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	// Service.Import opens the book, so add the unread one to the store directly.
	unread, err := h.store.Import(ctx, "unread", "/books/Unread.pdf", "hash-unread", library.BookFormatPDF, 10, time.Now())
	require.NoError(t, err)
	reading := h.importBook(h.writePDF("Reading.pdf", "%PDF-1.7\nreading"))
	finished := h.importBook(h.writePDF("Finished.pdf", "%PDF-1.7\nfinished"))
	_, err = h.service.Open(ctx, reading.Book.ID)
	require.NoError(t, err)
	require.NoError(t, h.service.SaveReadingPosition(ctx, reading.Book.ID, 2, 5, ""))
	_, err = h.service.Open(ctx, finished.Book.ID)
	require.NoError(t, err)
	require.NoError(t, h.service.SaveReadingPosition(ctx, finished.Book.ID, 5, 5, ""))
	work, err := h.service.CreateCollection(ctx, "Work")
	require.NoError(t, err)
	require.NoError(t, h.service.AddBookToCollection(ctx, work.ID, unread.ID))
	require.NoError(t, h.service.AddBookToCollection(ctx, work.ID, finished.Book.ID))
	reader := h.reader()

	titles := func(filter books.ShelfFilter) map[string]books.ReadingStatus {
		t.Helper()
		shelf, err := reader.List(ctx, filter)
		require.NoError(t, err)
		statuses := map[string]books.ReadingStatus{}
		for _, book := range shelf {
			statuses[book.Title] = book.Status
		}
		return statuses
	}
	assert.Equal(t, map[string]books.ReadingStatus{
		"Unread": books.StatusUnread, "Reading": books.StatusReading, "Finished": books.StatusFinished,
	}, titles(books.ShelfFilter{}))
	assert.Equal(t, map[string]books.ReadingStatus{"Reading": books.StatusReading},
		titles(books.ShelfFilter{Status: books.StatusReading}))
	assert.Equal(t, map[string]books.ReadingStatus{"Unread": books.StatusUnread, "Finished": books.StatusFinished},
		titles(books.ShelfFilter{CollectionID: work.ID}))
	assert.Equal(t, map[string]books.ReadingStatus{"Finished": books.StatusFinished},
		titles(books.ShelfFilter{CollectionID: work.ID, Status: books.StatusFinished, Format: library.BookFormatPDF}))
	assert.Empty(t, titles(books.ShelfFilter{Format: library.BookFormatEPUB}))

	collections, err := reader.Collections(ctx)
	require.NoError(t, err)
	assert.Equal(t, []library.Collection{
		{ID: work.ID, Name: "Work", BookIDs: []string{unread.ID, finished.Book.ID}},
	}, collections)

	_, err = reader.List(ctx, books.ShelfFilter{CollectionID: work.ID + 1})
	require.ErrorIs(t, err, library.ErrCollectionNotFound)
	for _, filter := range []books.ShelfFilter{{Status: "done"}, {Format: "mobi"}, {CollectionID: -1}} {
		_, err = reader.List(ctx, filter)
		assert.ErrorIs(t, err, books.ErrInvalidShelfFilter, filter)
	}
}

func TestStatusOf(t *testing.T) {
	assert.Equal(t, books.StatusUnread, books.StatusOf(library.Book{LastPage: 3, PageCount: 3}))
	assert.Equal(t, books.StatusReading, books.StatusOf(library.Book{LastOpenedAt: "now", LastPage: 1}),
		"a book whose page count is not known yet")
	assert.Equal(t, books.StatusReading, books.StatusOf(library.Book{LastOpenedAt: "now", LastPage: 2, PageCount: 3}))
	assert.Equal(t, books.StatusFinished, books.StatusOf(library.Book{LastOpenedAt: "now", LastPage: 3, PageCount: 3}))
}

func TestReaderSearchesBookAndLibrary(t *testing.T) {
	h := newHarness(t)
	guide := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nguide"))
	notes := h.importBook(h.writePDF("Notes.pdf", "%PDF-1.7\nnotes"))
	h.saveSegments(guide.Book.ID, 2, pdfSegment(1, "Context builder filters."), pdfSegment(2, "Nothing here."))
	h.saveSegments(notes.Book.ID, 1, pdfSegment(1, "Unrelated retrieval notes."))
	reader := h.reader()

	results, err := reader.SearchBook(t.Context(), guide.Book.ID, "context builder", 10)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 1, results[0].Ordinal)

	hits, err := reader.SearchLibrary(t.Context(), "context builder", 0, 0)
	require.NoError(t, err)
	require.Len(t, hits, 1)
	assert.Equal(t, guide.Book.ID, hits[0].Book.ID)
	assert.Positive(t, hits[0].TotalMatches)

	_, err = reader.SearchLibrary(t.Context(), "  ", 0, 0)
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
	_, err = reader.SearchBook(t.Context(), "missing", "context", 10)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestReaderReadsSegmentRanges(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Pages.pdf", "%PDF-1.7\npages"))
	h.saveSegments(opened.Book.ID, 4, pdfSegment(1, "one"), pdfSegment(2, "two"), pdfSegment(4, "four"))
	reader := h.reader()

	segments, err := reader.Segments(t.Context(), opened.Book.ID, 2, 4)
	require.NoError(t, err)
	require.Len(t, segments, 2, "the unindexed page 3 is left out")
	assert.Equal(t, 2, segments[0].Ordinal)
	assert.Equal(t, "two", segments[0].Text)
	assert.Equal(t, 4, segments[1].Ordinal)

	_, err = reader.Segments(t.Context(), opened.Book.ID, 3, 2)
	assert.ErrorIs(t, err, library.ErrInvalidSegmentRange)
	_, err = reader.Segments(t.Context(), opened.Book.ID, 0, 2)
	assert.ErrorIs(t, err, library.ErrInvalidSegmentRange)
	_, err = reader.Segments(t.Context(), "missing", 1, 2)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestReaderBuildsContentsAndReadsChapters(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Chapters.pdf", "%PDF-1.7\nchapters"))
	id := opened.Book.ID
	h.saveSegments(id, 6,
		headedSegment(1, "", "cover"),
		headedSegment(2, "Part I > Chapter 1", "chapter one"),
		headedSegment(3, "Part I > Chapter 1 > 1.1 Setup", "setup"),
		headedSegment(4, "Part I > Chapter 2", "chapter two"),
		headedSegment(5, "Part I > Chapter 2", "more of chapter two"),
		headedSegment(6, "Appendix", "appendix"),
	)
	reader := h.reader()

	contents, err := reader.Contents(t.Context(), id)
	require.NoError(t, err)
	assert.Equal(t, []books.Heading{
		{Path: "Part I", Title: "Part I", Level: 1, FirstSegment: 2, LastSegment: 5},
		{Path: "Part I > Chapter 1", Title: "Chapter 1", Level: 2, FirstSegment: 2, LastSegment: 3},
		{Path: "Part I > Chapter 1 > 1.1 Setup", Title: "1.1 Setup", Level: 3, FirstSegment: 3, LastSegment: 3},
		{Path: "Part I > Chapter 2", Title: "Chapter 2", Level: 2, FirstSegment: 4, LastSegment: 5},
		{Path: "Appendix", Title: "Appendix", Level: 1, FirstSegment: 6, LastSegment: 6},
	}, contents)

	heading, segments, err := reader.Chapter(t.Context(), id, " Part I > Chapter 1 ")
	require.NoError(t, err)
	assert.Equal(t, "Chapter 1", heading.Title)
	texts := make([]string, len(segments))
	for i, segment := range segments {
		texts[i] = segment.Text
	}
	assert.Equal(t, []string{"chapter one", "setup"}, texts)

	_, _, err = reader.Chapter(t.Context(), id, "Chapter 1")
	assert.ErrorIs(t, err, books.ErrChapterNotFound)
	_, err = reader.Contents(t.Context(), "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, _, err = reader.Chapter(t.Context(), "missing", "Appendix")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestReaderListsHighlightsAndBookmarks(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Notes.pdf", "%PDF-1.7\nnotes"))
	id := opened.Book.ID
	highlight, err := h.service.AddHighlight(t.Context(), id, library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  2,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.2, Width: 0.3, Height: 0.04}},
		},
		PageCount: 5,
		Color:     "green",
		Text:      "a highlighted passage",
	})
	require.NoError(t, err)
	bookmark, err := h.service.AddBookmark(t.Context(), id, library.NewBookmark{
		Location:  library.PDFBookmarkLocation{Page: 3},
		PageCount: 5,
	})
	require.NoError(t, err)
	reader := h.reader()

	highlights, err := reader.Highlights(t.Context(), id)
	require.NoError(t, err)
	assert.Equal(t, []library.BookHighlight{highlight}, highlights)
	bookmarks, err := reader.Bookmarks(t.Context(), id)
	require.NoError(t, err)
	assert.Equal(t, []library.BookBookmark{bookmark}, bookmarks)
}

func TestReaderListsNotesWithTheirBooks(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Notes.pdf", "%PDF-1.7\nnotes"))
	id := opened.Book.ID
	highlight, err := h.service.AddHighlight(t.Context(), id, library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  2,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.2, Width: 0.3, Height: 0.04}},
		},
		PageCount: 5,
		Color:     "green",
		Text:      "a highlighted passage",
	})
	require.NoError(t, err)
	noted, err := h.service.ChangeHighlightNote(t.Context(), id, highlight.ID, "a note")
	require.NoError(t, err)

	notes, err := h.reader().Notes(t.Context(), "", 10)
	require.NoError(t, err)
	require.Len(t, notes, 1)
	assert.Equal(t, id, notes[0].Book.ID)
	assert.Equal(t, "Notes", notes[0].Book.Display())
	assert.Equal(t, noted, notes[0].Highlight)

	_, err = h.reader().Notes(t.Context(), "missing", 10)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestReaderFindsTheLastOpenedBook(t *testing.T) {
	h := newHarness(t)
	first := h.importBook(h.writePDF("First.pdf", "%PDF-1.7\nfirst"))
	second := h.importBook(h.writePDF("Second.pdf", "%PDF-1.7\nsecond"))

	_, err := h.service.Open(t.Context(), second.Book.ID)
	require.NoError(t, err)
	_, err = h.service.Open(t.Context(), first.Book.ID)
	require.NoError(t, err)
	require.NoError(t, h.service.SaveReadingPosition(t.Context(), first.Book.ID, 3, 5, ""))

	book, err := h.reader().LastOpened(t.Context())
	require.NoError(t, err)
	assert.Equal(t, first.Book.ID, book.ID)
	assert.Equal(t, 3, book.LastPage)
}

func TestReaderReportsNoOpenedBook(t *testing.T) {
	h := newHarness(t)
	_, err := h.reader().LastOpened(t.Context())
	require.ErrorIs(t, err, books.ErrNoOpenedBook, "an empty library")

	_, err = h.store.Import(t.Context(), "never-opened", "/books/Unread.pdf", "hash", library.BookFormatPDF, 10, time.Now())
	require.NoError(t, err)
	_, err = h.reader().LastOpened(t.Context())
	assert.ErrorIs(t, err, books.ErrNoOpenedBook, "a library whose books were never opened")
}

func TestReaderReportsDatabaseFailures(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nguide"))
	id := opened.Book.ID
	h.saveSegments(id, 2, headedSegment(1, "Chapter 1", "context builder"), headedSegment(2, "Chapter 1", "more"))
	highlight, err := h.service.AddHighlight(t.Context(), id, library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  1,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.2, Width: 0.3, Height: 0.04}},
		},
		PageCount: 2,
		Color:     "yellow",
		Text:      "context builder",
	})
	require.NoError(t, err)
	_, err = h.service.ChangeHighlightNote(t.Context(), id, highlight.ID, "a note")
	require.NoError(t, err)
	reader := h.reader()
	ctx := t.Context()

	// A view without the text column keeps headings readable but fails the
	// query that reads the segments of a chapter.
	h.execSQL("ALTER TABLE book_segments RENAME TO book_segments_data")
	h.execSQL("CREATE VIEW book_segments AS SELECT id, book_id, ordinal, heading_path FROM book_segments_data")
	_, _, err = reader.Chapter(ctx, id, "Chapter 1")
	assert.ErrorContains(t, err, "list book segments")

	h.execSQL("DROP VIEW book_segments")
	_, err = reader.List(ctx, books.ShelfFilter{})
	assert.ErrorContains(t, err, "book_segments")
	h.execSQL("ALTER TABLE book_segments_data RENAME TO book_segments")

	// Without foreign keys enforced, removing the book leaves its segments
	// searchable and its notes listed, and both leave out what has no book.
	h.execSQL("DELETE FROM books")
	hits, err := reader.SearchLibrary(ctx, "context builder", 0, 0)
	require.NoError(t, err)
	assert.Empty(t, hits)
	notes, err := reader.Notes(ctx, "", 10)
	require.NoError(t, err)
	assert.Empty(t, notes)

	h.execSQL("ALTER TABLE books RENAME TO books_data")
	_, err = reader.SearchLibrary(ctx, "context builder", 0, 0)
	assert.ErrorContains(t, err, "get books")
	_, err = reader.Notes(ctx, "", 10)
	assert.ErrorContains(t, err, "get books")
	_, err = reader.List(ctx, books.ShelfFilter{})
	assert.ErrorContains(t, err, "list books")
	_, err = reader.LastOpened(ctx)
	assert.ErrorContains(t, err, "list books")
}

func TestReaderReportsCollectionFailures(t *testing.T) {
	h := newHarness(t)
	work, err := h.service.CreateCollection(t.Context(), "Work")
	require.NoError(t, err)
	reader := h.reader()

	h.execSQL("DROP TABLE collection_books")
	_, err = reader.Collections(t.Context())
	assert.ErrorContains(t, err, "list collection books")
	_, err = reader.List(t.Context(), books.ShelfFilter{CollectionID: work.ID})
	assert.ErrorContains(t, err, "list collection books")
}
