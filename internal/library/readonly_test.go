package library_test

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

func TestOpenReadOnlyReadsWhileTheAppHasTheLibraryOpen(t *testing.T) {
	path := filepath.Join(t.TempDir(), "Application Support", "library.sqlite3")
	writer, err := openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = writer.Close() })
	book, err := writer.Import(t.Context(), "book-1", "/books/Guide.pdf", "hash-1", library.BookFormatPDF, 10, time.Now())
	require.NoError(t, err)

	reader, err := library.OpenReadOnly(t.Context(), path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = reader.Close() })
	books, err := reader.List(t.Context())
	require.NoError(t, err)
	require.Len(t, books, 1)
	assert.Equal(t, book.ID, books[0].ID)

	_, err = writer.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{pageSegment(1, "fresh text")}, 1, time.Now())
	require.NoError(t, err)
	segments, err := reader.ListBookSegments(t.Context(), book.ID, 1, 1)
	require.NoError(t, err)
	require.Len(t, segments, 1, "the reader sees what the app saved after it opened")

	_, err = reader.Rename(t.Context(), book.ID, "Renamed", time.Now())
	require.Error(t, err, "a read-only store must reject writes")
	again, err := writer.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Empty(t, again.DisplayName)
}

func TestOpenReadOnlyReportsMissingLibrary(t *testing.T) {
	_, err := library.OpenReadOnly(t.Context(), filepath.Join(t.TempDir(), "library.sqlite3"))
	assert.ErrorIs(t, err, library.ErrLibraryNotFound)

	_, err = library.OpenReadOnly(t.Context(), filepath.Join(t.TempDir(), "file", "library.sqlite3"))
	assert.ErrorIs(t, err, library.ErrLibraryNotFound)
}

func TestOpenReadOnlyRejectsUnreadableLibrary(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "file")
	require.NoError(t, os.WriteFile(file, nil, 0o600))
	_, err := library.OpenReadOnly(t.Context(), filepath.Join(file, "library.sqlite3"))
	require.Error(t, err)
	assert.NotErrorIs(t, err, library.ErrLibraryNotFound)

	notSQLite := filepath.Join(dir, "library.sqlite3")
	require.NoError(t, os.WriteFile(notSQLite, []byte("not a database"), 0o600))
	_, err = library.OpenReadOnly(t.Context(), notSQLite)
	assert.ErrorContains(t, err, "open library database")
}

func TestOpenReadOnlyRejectsSchemaMismatch(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	writer, err := openStore(path)
	require.NoError(t, err)
	_, err = writer.DB().ExecContext(t.Context(), "DELETE FROM goose_db_version WHERE version_id = (SELECT MAX(version_id) FROM goose_db_version)")
	require.NoError(t, err)
	require.NoError(t, writer.Close())

	_, err = library.OpenReadOnly(t.Context(), path)
	assert.ErrorIs(t, err, library.ErrLibrarySchemaMismatch)
}
