package mcp_test

import (
	"context"
	"database/sql"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/mcp"
)

func TestToolsReportUnreadableSegments(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	store := library.New(path)
	require.NoError(t, store.Connect())
	t.Cleanup(func() { _ = store.Close() })
	f := &fixture{t: t, store: store, session: connect(t, func(ctx context.Context) (*library.Store, error) {
		return library.OpenReadOnly(ctx, path)
	})}
	f.addBook("book", "Book", library.BookFormatPDF, page(1, "", "text"))

	db, err := sql.Open("sqlite", path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = db.Close() })
	_, err = db.ExecContext(t.Context(), "DROP TABLE book_segments")
	require.NoError(t, err)

	assert.Contains(t, f.call("list_books", nil, nil), "book_segments")

	_, err = db.ExecContext(t.Context(), "DROP TABLE collection_books")
	require.NoError(t, err)
	assert.Contains(t, f.call("list_collections", nil, nil), "collection_books")
	assert.Contains(t, f.call("get_current_page", map[string]any{"book_id": "book"}, nil), "book_segments")
	assert.Contains(t, f.call("read_pages", map[string]any{"book_id": "book", "first_page": 1}, nil), "book_segments")
}

func TestHighlightPageOfAnUnknownLocation(t *testing.T) {
	assert.Equal(t, 3, mcp.HighlightPage(library.PDFHighlightLocation{Page: 3}))
	assert.Equal(t, 2, mcp.HighlightPage(library.EPUBHighlightLocation{Section: 2}))
	assert.Zero(t, mcp.HighlightPage(nil))
}
