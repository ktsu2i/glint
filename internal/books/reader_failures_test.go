package books_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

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
