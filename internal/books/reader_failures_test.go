package books_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestReaderReportsDatabaseFailures(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nguide"))
	id := opened.Book.ID
	h.saveSegments(id, 2, headedSegment(1, "Chapter 1", "context builder"), headedSegment(2, "Chapter 1", "more"))
	reader := h.reader()
	ctx := t.Context()

	// A view without the text column keeps headings readable but fails the
	// query that reads the segments of a chapter.
	h.execSQL("ALTER TABLE book_segments RENAME TO book_segments_data")
	h.execSQL("CREATE VIEW book_segments AS SELECT id, book_id, ordinal, heading_path FROM book_segments_data")
	_, _, err := reader.Chapter(ctx, id, "Chapter 1")
	assert.ErrorContains(t, err, "list book segments")

	h.execSQL("DROP VIEW book_segments")
	_, err = reader.List(ctx)
	assert.ErrorContains(t, err, "book_segments")
	h.execSQL("ALTER TABLE book_segments_data RENAME TO book_segments")

	// Without foreign keys enforced, removing the book leaves its segments
	// searchable, and the search leaves out the hit without a book.
	h.execSQL("DELETE FROM books")
	hits, err := reader.SearchLibrary(ctx, "context builder", 0, 0)
	require.NoError(t, err)
	assert.Empty(t, hits)

	h.execSQL("ALTER TABLE books RENAME TO books_data")
	_, err = reader.SearchLibrary(ctx, "context builder", 0, 0)
	assert.ErrorContains(t, err, "get books")
	_, err = reader.List(ctx)
	assert.ErrorContains(t, err, "list books")
	_, err = reader.LastOpened(ctx)
	assert.ErrorContains(t, err, "list books")
}
