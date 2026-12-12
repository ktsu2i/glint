package library_test

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

func TestOpenReportsDatabaseSetupFailures(t *testing.T) {
	t.Run("parent is a file", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "blocked")
		require.NoError(t, os.WriteFile(path, nil, 0o600))
		store, err := openStore(filepath.Join(path, "library.sqlite3"))
		assert.Nil(t, store)
		assert.ErrorContains(t, err, "create library database directory")
	})
	t.Run("database is a directory", func(t *testing.T) {
		store, err := openStore(t.TempDir())
		assert.Nil(t, store)
		assert.ErrorContains(t, err, "apply library pragma")
	})
	t.Run("migration conflicts with an existing table", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "library.sqlite3")
		db, err := sql.Open("sqlite", path)
		require.NoError(t, err)
		execSQL(t, db, "CREATE TABLE books (id TEXT)")
		require.NoError(t, db.Close())

		store, err := openStore(path)
		assert.Nil(t, store)
		assert.ErrorContains(t, err, "apply library migrations")
	})
	t.Run("failed normalization leaves the store disconnected", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "library.sqlite3")
		db, closeDB := migrateOnly(t, path)
		execSQL(t, db, "DROP TABLE app_settings")
		closeDB()

		store := library.New(path)
		assert.ErrorContains(t, store.Connect(), "read app setting")
		assert.Nil(t, store.DB())
		assert.Nil(t, store.Queries())
	})
}

func TestStoreReportsFailedQueries(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()

	_, err = store.Import(ctx, "", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	assert.ErrorContains(t, err, "required")
	_, err = store.Setting(ctx, " ")
	assert.ErrorContains(t, err, "required")
	assert.ErrorContains(t, store.SaveSetting(ctx, " ", "value"), "required")
	assert.ErrorContains(t, store.SaveSettingResettingPageLayouts(ctx, " ", "value"), "required")
	_, err = store.Relink(ctx, "missing", "/tmp/Guide.pdf", "hash", 10, now)
	assert.ErrorIs(t, err, library.ErrBookNotFound)

	require.NoError(t, store.Close())

	_, err = store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	assert.ErrorContains(t, err, "save imported book")
	_, err = store.List(ctx)
	assert.ErrorContains(t, err, "list books")
	_, err = store.Get(ctx, "book")
	assert.ErrorContains(t, err, "get book")
	assert.ErrorContains(t, store.MarkOpened(ctx, "book", now), "mark book opened")
	assert.ErrorContains(t, store.SaveReadingPosition(ctx, "book", 1, 2, "", now), "database is closed")
	_, err = store.Setting(ctx, "theme")
	assert.ErrorContains(t, err, "read app setting")
	assert.ErrorContains(t, store.SaveSetting(ctx, "theme", "dark"), "save app setting")
	_, err = store.FirstMissingOrdinal(ctx, "book")
	assert.ErrorContains(t, err, "find first missing segment")
	_, err = store.BookSegmentCount(ctx, "book")
	assert.ErrorContains(t, err, "count book segments")
	assert.ErrorContains(t, store.NormalizeStoredSegmentTexts(ctx), "read app setting")
	_, err = store.ListCollections(ctx)
	assert.ErrorContains(t, err, "list collections")
	_, err = store.GetCollection(ctx, 1)
	assert.ErrorContains(t, err, "get collection")
	assert.ErrorContains(t, store.DeleteCollection(ctx, 1), "delete collection")
}

func TestStoreRollsBackRejectedWrites(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	require.NoError(t, store.SavePageLayout(ctx, book.ID, library.PageLayoutSpread, now))
	_, err = store.SaveBookSegments(ctx, book.ID, []library.BookSegment{pageSegment(1, "original")}, 1, now)
	require.NoError(t, err)

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_reading_state BEFORE INSERT ON book_reading_states
		BEGIN SELECT RAISE(ABORT, 'reading state unavailable'); END`)
	assert.ErrorContains(t, store.SaveReadingPosition(ctx, book.ID, 2, 3, "", now), "save reading position")
	assert.ErrorContains(t, store.SaveBindingDirection(ctx, book.ID, library.BindingRightToLeft, now), "save binding direction")
	assert.ErrorContains(t, store.SavePageLayout(ctx, book.ID, library.PageLayoutSingle, now), "save page layout")

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_new_segment BEFORE INSERT ON book_segments
		BEGIN SELECT RAISE(ABORT, 'segment unavailable'); END`)
	_, err = store.SaveBookSegments(ctx, book.ID, []library.BookSegment{pageSegment(1, "replacement")}, 3, now)
	assert.ErrorContains(t, err, "save book segments")

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_segment_delete BEFORE DELETE ON book_segments
		BEGIN SELECT RAISE(ABORT, 'segment unavailable'); END`)
	_, err = store.Relink(ctx, book.ID, "/tmp/New.pdf", "replacement", 20, now)
	assert.ErrorContains(t, err, "clear stale book segments")

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_layout_reset BEFORE UPDATE OF page_layout ON book_reading_states
		BEGIN SELECT RAISE(ABORT, 'layout unavailable'); END`)
	assert.ErrorContains(t, store.SaveSettingResettingPageLayouts(ctx, "layout", "single"), "reset page layouts")
	value, err := store.Setting(ctx, "layout")
	require.NoError(t, err)
	assert.Empty(t, value)

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_setting BEFORE INSERT ON app_settings
		BEGIN SELECT RAISE(ABORT, 'settings unavailable'); END`)
	assert.ErrorContains(t, store.SaveSettingResettingPageLayouts(ctx, "layout", "single"), "save app setting")

	persisted, err := store.Get(ctx, book.ID)
	require.NoError(t, err)
	assert.Equal(t, 1, persisted.PageCount)
	assert.Equal(t, book.SourcePath, persisted.SourcePath)
	assert.Equal(t, library.PageLayoutSpread, persisted.PageLayout)
	results, err := store.SearchBookSegments(ctx, book.ID, "original", 10)
	require.NoError(t, err)
	assert.Len(t, results, 1)
}

func TestStoreReportsAnnotationFailures(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	location := library.PDFBookmarkLocation{Page: 1}

	_, err = store.ListBookmarks(ctx, " ")
	assert.ErrorIs(t, err, library.ErrInvalidBookmark)
	_, err = store.ListBookmarks(ctx, "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	assert.ErrorIs(t, store.DeleteBookmark(ctx, "missing", location), library.ErrBookNotFound)
	_, err = store.ListHighlights(ctx, " ")
	assert.ErrorIs(t, err, library.ErrInvalidHighlight)
	assert.ErrorIs(t, store.DeleteHighlight(ctx, "missing", 1), library.ErrBookNotFound)

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER discard_saved_bookmark AFTER INSERT ON book_bookmarks
		BEGIN DELETE FROM book_bookmarks WHERE book_id = NEW.book_id; END`)
	_, err = store.SaveBookmark(ctx, book.ID, library.NewBookmark{PageCount: 2, Location: location}, now)
	assert.ErrorContains(t, err, "read saved bookmark")
	execSQL(t, store.DB(), "DROP TABLE book_bookmarks")
	_, err = store.ListBookmarks(ctx, book.ID)
	assert.ErrorContains(t, err, "list bookmarks")
	assert.ErrorContains(t, store.DeleteBookmark(ctx, book.ID, location), "delete bookmark")

	execSQL(t, store.DB(), `INSERT INTO book_highlights (id, book_id, page_number, color, text, rects, created_at)
		VALUES (1, 'book', 1, 'yellow', 'selected', 'invalid JSON', 'now')`)
	_, err = store.ListHighlights(ctx, book.ID)
	assert.ErrorContains(t, err, "decode highlight 1 rects")
	execSQL(t, store.DB(), "UPDATE book_highlights SET note = 'note' WHERE id = 1")
	_, err = store.ListHighlightNotes(ctx, "", 10)
	assert.ErrorContains(t, err, "decode highlight 1 rects")
	execSQL(t, store.DB(), `CREATE TEMP TRIGGER discard_updated_highlight AFTER UPDATE ON book_highlights
		BEGIN DELETE FROM book_highlights WHERE id = NEW.id; END`)
	_, err = store.UpdateHighlightColor(ctx, book.ID, 1, "green")
	assert.ErrorContains(t, err, "read updated highlight")
	execSQL(t, store.DB(), `INSERT INTO book_highlights (id, book_id, page_number, color, text, rects, created_at)
		VALUES (1, 'book', 1, 'yellow', 'selected', 'invalid JSON', 'now')`)
	_, err = store.UpdateHighlightNote(ctx, book.ID, 1, "note")
	assert.ErrorContains(t, err, "read updated highlight")
	execSQL(t, store.DB(), "DROP TABLE book_highlights")
	_, err = store.ListHighlights(ctx, book.ID)
	assert.ErrorContains(t, err, "list highlights")
	_, err = store.ListHighlightNotes(ctx, "", 10)
	assert.ErrorContains(t, err, "list highlight notes")
	_, err = store.UpdateHighlightColor(ctx, book.ID, 1, "green")
	assert.ErrorContains(t, err, "update highlight color")
	_, err = store.UpdateHighlightNote(ctx, book.ID, 1, "note")
	assert.ErrorContains(t, err, "update highlight note")
	assert.ErrorContains(t, store.DeleteHighlight(ctx, book.ID, 1), "delete highlight")
}

func TestStoreReportsSearchFailures(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	_, err = store.ByHash(ctx, "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = store.SaveBookSegments(ctx, "missing", []library.BookSegment{pageSegment(1, "go api")}, 1, now)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = store.SaveBookSegments(ctx, book.ID, []library.BookSegment{pageSegment(1, "go api"), pageSegment(1, "duplicate")}, 1, now)
	assert.ErrorIs(t, err, library.ErrInvalidSegmentBatch)

	_, err = store.SaveBookSegments(ctx, book.ID, []library.BookSegment{pageSegment(1, "go api")}, 1, now)
	require.NoError(t, err)
	execSQL(t, store.DB(), "UPDATE book_segments SET ordinal = 'invalid'")
	_, err = store.SearchBookSegments(ctx, book.ID, "go", 1)
	assert.ErrorContains(t, err, "search book segments")
	assert.ErrorContains(t, err, "invalid")
	execSQL(t, store.DB(), "DROP TABLE book_segments_fts")
	_, err = store.SearchLibrarySegments(ctx, "api", 1, 1)
	assert.ErrorContains(t, err, "search library segments")
}

func TestNormalizeStoredSegmentsReportsFailures(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(ctx, book.ID, []library.BookSegment{pageSegment(1, "api")}, 1, now)
	require.NoError(t, err)
	execSQL(t, store.DB(), "UPDATE book_segments SET text = 'ａｐｉ'")
	require.NoError(t, store.SaveSetting(ctx, library.SegmentTextFormSetting, ""))
	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_normalization BEFORE UPDATE OF text ON book_segments
		BEGIN SELECT RAISE(ABORT, 'text unavailable'); END`)
	assert.ErrorContains(t, store.NormalizeStoredSegmentTexts(ctx), "normalize segment text")
	marker, err := store.Setting(ctx, library.SegmentTextFormSetting)
	require.NoError(t, err)
	assert.Empty(t, marker)
	execSQL(t, store.DB(), "DROP TABLE book_segments")
	assert.ErrorContains(t, store.NormalizeStoredSegmentTexts(ctx), "list segment texts")
	_, err = store.ListBookSegments(ctx, book.ID, 1, 1)
	assert.ErrorContains(t, err, "list book segments")
	_, err = store.ListSegmentHeadings(ctx, book.ID)
	assert.ErrorContains(t, err, "list segment headings")
}

func TestStoreReportsCollectionFailures(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	work, err := store.CreateCollection(ctx, "Work", now)
	require.NoError(t, err)
	require.NoError(t, store.AddBookToCollection(ctx, work.ID, book.ID, now))

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_collection BEFORE INSERT ON collections
		BEGIN SELECT RAISE(ABORT, 'collection unavailable'); END`)
	_, err = store.CreateCollection(ctx, "Later", now)
	assert.ErrorContains(t, err, "create collection")

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_member BEFORE INSERT ON collection_books
		BEGIN SELECT RAISE(ABORT, 'member unavailable'); END`)
	assert.ErrorContains(t, store.AddBookToCollection(ctx, work.ID, book.ID, now), "add book to collection")
	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_member_delete BEFORE DELETE ON collection_books
		BEGIN SELECT RAISE(ABORT, 'member unavailable'); END`)
	assert.ErrorContains(t, store.RemoveBookFromCollection(ctx, work.ID, book.ID), "remove book from collection")

	// A temporary table shadows the real one, so queries on it fail.
	execSQL(t, store.DB(), `CREATE TEMP TABLE collection_books (unrelated INTEGER)`)
	_, err = store.ListCollections(ctx)
	assert.ErrorContains(t, err, "list collection books")
	execSQL(t, store.DB(), `DROP TABLE temp.collection_books`)

	execSQL(t, store.DB(), `CREATE TEMP TABLE collections (unrelated INTEGER)`)
	_, err = store.CreateCollection(ctx, "Later", now)
	assert.ErrorContains(t, err, "find collection by name")
	assert.ErrorContains(t, store.AddBookToCollection(ctx, work.ID, book.ID, now), "get collection")
}
