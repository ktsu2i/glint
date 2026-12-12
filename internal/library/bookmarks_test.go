package library_test

import (
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

func pdfBookmark(page, pageCount int) library.NewBookmark {
	return library.NewBookmark{Location: library.PDFBookmarkLocation{Page: page}, PageCount: pageCount}
}

func TestStorePersistsUniqueBookmarksAndDeletesThem(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	now := time.Date(2026, 6, 23, 9, 0, 0, 0, time.UTC)
	store, err := openStore(path)
	require.NoError(t, err)
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	first, err := store.SaveBookmark(t.Context(), book.ID, pdfBookmark(7, 20), now)
	require.NoError(t, err)
	_, err = store.SaveBookmark(t.Context(), book.ID, pdfBookmark(7, 20), now.Add(time.Minute))
	require.NoError(t, err)
	_, err = store.SaveBookmark(t.Context(), book.ID, pdfBookmark(3, 20), now.Add(2*time.Minute))
	require.NoError(t, err)
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	bookmarks, err := store.ListBookmarks(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 2)
	assert.Equal(t, []library.BookmarkLocation{library.PDFBookmarkLocation{Page: 3}, library.PDFBookmarkLocation{Page: 7}},
		[]library.BookmarkLocation{bookmarks[0].Location, bookmarks[1].Location})
	assert.Equal(t, first.CreatedAt, bookmarks[1].CreatedAt, "saving the same page must not replace its creation time")

	require.NoError(t, store.DeleteBookmark(t.Context(), book.ID, library.PDFBookmarkLocation{Page: 7}))
	require.NoError(t, store.DeleteBookmark(t.Context(), book.ID, library.PDFBookmarkLocation{Page: 7}), "deletion is idempotent")
	bookmarks, err = store.ListBookmarks(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 1)
	assert.Equal(t, library.PDFBookmarkLocation{Page: 3}, bookmarks[0].Location)
}

func TestStoreValidatesAndClearsStaleBookmarks(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	_, err = store.SaveBookmark(t.Context(), book.ID, pdfBookmark(1, 1), now)
	require.NoError(t, err, "the only page of a one-page book can be bookmarked")
	_, err = store.SaveBookmark(t.Context(), book.ID, pdfBookmark(0, 10), now)
	assert.ErrorIs(t, err, library.ErrInvalidBookmark)
	_, err = store.SaveBookmark(t.Context(), book.ID, pdfBookmark(11, 10), now)
	assert.ErrorIs(t, err, library.ErrInvalidBookmark)
	_, err = store.SaveBookmark(t.Context(), "missing", pdfBookmark(1, 10), now)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = store.SaveBookmark(t.Context(), book.ID, library.NewBookmark{PageCount: 10}, now)
	assert.ErrorIs(t, err, library.ErrInvalidBookmark, "a bookmark needs a location")
	assert.ErrorIs(t, store.DeleteBookmark(t.Context(), book.ID, library.PDFBookmarkLocation{Page: 0}), library.ErrInvalidBookmark)
	assert.ErrorIs(t, store.DeleteBookmark(t.Context(), book.ID, nil), library.ErrInvalidBookmark)
	_, err = store.SaveBookmark(t.Context(), book.ID, library.NewBookmark{
		Location: library.EPUBBookmarkLocation{Section: 1, CFI: "/6/4"}, PageCount: 10,
	}, now)
	assert.ErrorIs(t, err, library.ErrInvalidBookmark)
	_, err = store.SaveBookmark(t.Context(), book.ID, library.NewBookmark{
		Location: library.EPUBBookmarkLocation{Section: 1, CFI: "epubcfi(/6/4!/4/2/1:0)", Progress: 1.5}, PageCount: 10,
	}, now)
	assert.ErrorIs(t, err, library.ErrInvalidBookmark)
	assert.ErrorIs(t, store.DeleteBookmark(t.Context(), book.ID, library.EPUBBookmarkLocation{Section: 1, CFI: "/6/4"}), library.ErrInvalidBookmark)
}

func TestStoreKeepsEPUBBookmarksApartByCFI(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Date(2026, 11, 26, 9, 0, 0, 0, time.UTC)
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.epub", "hash-1", "epub", 10, now)
	require.NoError(t, err)

	later := library.EPUBBookmarkLocation{Section: 3, CFI: "epubcfi(/6/8!/4/20/1:0)", Progress: 0.6}
	earlier := library.EPUBBookmarkLocation{Section: 3, CFI: "epubcfi(/6/8!/4/2/1:0)", Progress: 0.5}
	_, err = store.SaveBookmark(t.Context(), book.ID, library.NewBookmark{Location: later, PageCount: 5}, now)
	require.NoError(t, err)
	saved, err := store.SaveBookmark(t.Context(), book.ID, library.NewBookmark{Location: earlier, PageCount: 5}, now.Add(time.Minute))
	require.NoError(t, err)
	assert.Equal(t, library.BookBookmark{
		Location:  earlier,
		CreatedAt: now.Add(time.Minute).Format(time.RFC3339Nano),
	}, saved)

	bookmarks, err := store.ListBookmarks(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 2)
	assert.Equal(t, []library.BookmarkLocation{earlier, later}, []library.BookmarkLocation{bookmarks[0].Location, bookmarks[1].Location},
		"bookmarks in a section are listed in reading order")

	require.NoError(t, store.DeleteBookmark(t.Context(), book.ID, later))
	bookmarks, err = store.ListBookmarks(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 1)
	assert.Equal(t, earlier, bookmarks[0].Location)
}

func TestStoreKeepsBookmarksWhenPDFContentChanges(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookmark(t.Context(), book.ID, pdfBookmark(4, 10), now)
	require.NoError(t, err)

	_, err = store.Relink(t.Context(), book.ID, "/tmp/Guide.pdf", "hash-2", 11, now.Add(time.Minute))
	require.NoError(t, err)
	bookmarks, err := store.ListBookmarks(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 1, "bookmarks are user data and must survive a content change")
	assert.Equal(t, library.PDFBookmarkLocation{Page: 4}, bookmarks[0].Location)
}

// The marker methods have no statements, but line-based coverage (octocov)
// still counts them.
func TestLocationsImplementTheirInterfaces(t *testing.T) {
	assert.NotPanics(t, library.SealLocations)
	assert.Implements(t, (*library.BookmarkLocation)(nil), library.PDFBookmarkLocation{})
	assert.Implements(t, (*library.BookmarkLocation)(nil), library.EPUBBookmarkLocation{})
	assert.Implements(t, (*library.HighlightLocation)(nil), library.PDFHighlightLocation{})
	assert.Implements(t, (*library.HighlightLocation)(nil), library.EPUBHighlightLocation{})
}

func TestStoreReportsBookmarkFailures(t *testing.T) {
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

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER discard_saved_bookmark AFTER INSERT ON book_bookmarks
		BEGIN DELETE FROM book_bookmarks WHERE book_id = NEW.book_id; END`)
	_, err = store.SaveBookmark(ctx, book.ID, library.NewBookmark{PageCount: 2, Location: location}, now)
	assert.ErrorContains(t, err, "read saved bookmark")
	execSQL(t, store.DB(), "DROP TABLE book_bookmarks")
	_, err = store.ListBookmarks(ctx, book.ID)
	assert.ErrorContains(t, err, "list bookmarks")
	assert.ErrorContains(t, store.DeleteBookmark(ctx, book.ID, location), "delete bookmark")
}
