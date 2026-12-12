package library_test

import (
	"database/sql"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/migrations"
)

func latestMigrationVersion(t *testing.T) int {
	t.Helper()
	names, err := fs.Glob(migrations.FS, "*.sql")
	require.NoError(t, err)
	require.NotEmpty(t, names)
	latest := 0
	for _, name := range names {
		version, err := strconv.Atoi(strings.SplitN(name, "_", 2)[0])
		require.NoError(t, err)
		latest = max(latest, version)
	}
	return latest
}

func TestStorePersistsLibraryAndReadingPosition(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	now := time.Date(2026, time.June, 21, 10, 0, 0, 0, time.UTC)
	store, err := openStore(path)
	require.NoError(t, err)
	var version int
	require.NoError(t, store.DB().QueryRowContext(t.Context(), "SELECT MAX(version_id) FROM goose_db_version").Scan(&version))
	assert.Equal(t, latestMigrationVersion(t), version)

	book, err := store.Import(t.Context(), "book-1", "/tmp/Go Guide.pdf", "hash-1", "pdf", 120, now)
	require.NoError(t, err)
	assert.Equal(t, "Go Guide", book.Title)
	assert.Equal(t, "pdf", book.Format)
	assert.Equal(t, 1, book.LastPage)
	assert.Equal(t, "pending", book.CoverThumbnailStatus)
	require.NoError(t, store.MarkOpened(t.Context(), book.ID, now.Add(time.Minute)))
	require.NoError(t, store.SaveReadingPosition(t.Context(), book.ID, 7, 20, "", now.Add(2*time.Minute)))
	require.NoError(t, store.SaveCover(t.Context(), book.ID, "/tmp/cover.png", now.Add(3*time.Minute)))
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	books, err := store.List(t.Context())
	require.NoError(t, err)
	require.Len(t, books, 1)
	persisted := books[0]
	assert.Equal(t, 7, persisted.LastPage)
	assert.Empty(t, persisted.LastCFI)
	assert.Equal(t, library.BindingLeftToRight, persisted.BindingDirection)
	assert.Equal(t, 20, persisted.PageCount)
	assert.Equal(t, "ready", persisted.CoverThumbnailStatus)
	assert.NotEmpty(t, persisted.LastOpenedAt)
}

func TestStorePersistsNonSecretAppSettings(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	store, err := openStore(path)
	require.NoError(t, err)

	value, err := store.Setting(t.Context(), "missing")
	require.NoError(t, err)
	assert.Empty(t, value)
	require.NoError(t, store.SaveSetting(t.Context(), "appearance.theme", "dark"))
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	value, err = store.Setting(t.Context(), "appearance.theme")
	require.NoError(t, err)
	assert.Equal(t, "dark", value)
}

func TestStoreDeduplicatesByFileHashAndUpdatesLocation(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()

	first, err := store.Import(t.Context(), "book-1", "/old/Guide.pdf", "same-hash", "pdf", 10, now)
	require.NoError(t, err)
	second, err := store.Import(t.Context(), "book-2", "/new/Guide.pdf", "same-hash", "pdf", 11, now.Add(time.Minute))
	require.NoError(t, err)
	assert.Equal(t, first.ID, second.ID)
	assert.Equal(t, "/new/Guide.pdf", second.SourcePath)
	assert.EqualValues(t, 11, second.SizeBytes)
	books, err := store.List(t.Context())
	require.NoError(t, err)
	assert.Len(t, books, 1)
}

func TestStoreRemoveDeletesBookAndReadingState(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()

	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	require.NoError(t, store.SaveReadingPosition(t.Context(), book.ID, 4, 10, "", now))
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{pageSegment(1, "persisted text")}, 10, now)
	require.NoError(t, err)

	require.NoError(t, store.Remove(t.Context(), book.ID))
	_, err = store.Get(t.Context(), book.ID)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	assert.ErrorIs(t, store.Remove(t.Context(), book.ID), library.ErrBookNotFound)

	var remaining int
	require.NoError(t, store.DB().QueryRowContext(t.Context(), "SELECT COUNT(*) FROM book_reading_states WHERE book_id = ?", book.ID).Scan(&remaining))
	assert.Equal(t, 0, remaining)
	require.NoError(t, store.DB().QueryRowContext(t.Context(), "SELECT COUNT(*) FROM book_segments WHERE book_id = ?", book.ID).Scan(&remaining))
	assert.Equal(t, 0, remaining)
}

func TestStoreSavesAndSearchesBookPages(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Search.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	count, err := store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "A context builder keeps requests focused."),
		pageSegment(2, "Context builder. Context builder. Evidence remains visible."),
		pageSegment(3, "日本語の全文検索でも文中の検索語を見つける。"),
		pageSegment(4, "A literal %_ token must not become a wildcard."),
	}, 4, now)
	require.NoError(t, err)
	assert.Equal(t, 4, count)

	results, err := store.SearchBookSegments(t.Context(), book.ID, "CONTEXT builder", 20)
	require.NoError(t, err)
	require.Len(t, results, 2)
	assert.Equal(t, 2, results[0].Ordinal, "more phrase occurrences should rank first")
	assert.Contains(t, results[0].Excerpt, "Evidence remains visible")
	assert.GreaterOrEqual(t, results[0].MatchCount, 4)

	results, err = store.SearchBookSegments(t.Context(), book.ID, "検索語", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 3, results[0].Ordinal)
	results, err = store.SearchBookSegments(t.Context(), book.ID, "%_", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 4, results[0].Ordinal)

	count, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(2, "This page was replaced."),
	}, 4, now.Add(time.Minute))
	require.NoError(t, err)
	assert.Equal(t, 4, count)
	results, err = store.SearchBookSegments(t.Context(), book.ID, "context builder", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 1, results[0].Ordinal)
}

func TestStorePersistsBookPagesAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	now := time.Now()
	store, err := openStore(path)
	require.NoError(t, err)
	book, err := store.Import(t.Context(), "book-1", "/tmp/Persistent Search.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "Persistent lexical evidence."),
	}, 1, now)
	require.NoError(t, err)
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	count, err := store.BookSegmentCount(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, 1, count)
	results, err := store.SearchBookSegments(t.Context(), book.ID, "lexical evidence", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 1, results[0].Ordinal)
}

func TestStoreClearsIndexedPagesWhenPDFContentChanges(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "stale index"),
	}, 1, now)
	require.NoError(t, err)

	relinked, err := store.Relink(t.Context(), book.ID, "/tmp/Guide.pdf", "hash-2", 11, now.Add(time.Minute))
	require.NoError(t, err)
	assert.Equal(t, 0, relinked.PageCount)
	count, err := store.BookSegmentCount(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Zero(t, count)
}

func TestStoreSearchesLibraryAcrossBooks(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()

	guide, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	cookbook, err := store.Import(t.Context(), "book-2", "/tmp/Cookbook.pdf", "hash-2", "pdf", 10, now)
	require.NoError(t, err)
	notes, err := store.Import(t.Context(), "book-3", "/tmp/Notes.pdf", "hash-3", "pdf", 10, now)
	require.NoError(t, err)

	_, err = store.SaveBookSegments(t.Context(), guide.ID, []library.BookSegment{
		pageSegment(1, "Context builder filters what gets sent."),
		pageSegment(2, "Mention of context builder once more."),
	}, 2, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), cookbook.ID, []library.BookSegment{
		pageSegment(1, "Context builder. Context builder. Context builder."),
	}, 1, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), notes.ID, []library.BookSegment{
		pageSegment(1, "Unrelated lexical evidence about retrieval."),
	}, 1, now)
	require.NoError(t, err)

	hits, err := store.SearchLibrarySegments(t.Context(), "context builder", 3, 10)
	require.NoError(t, err)
	require.Len(t, hits, 2, "only matching books should be returned")
	assert.Equal(t, cookbook.ID, hits[0].BookID, "book with denser phrase matches ranks first")
	assert.GreaterOrEqual(t, hits[0].TotalMatches, 3)
	assert.NotEmpty(t, hits[0].Segments)
	assert.Equal(t, guide.ID, hits[1].BookID)
	assert.Len(t, hits[1].Segments, 2, "both matching pages from a book are kept under the per-book cap")

	limited, err := store.SearchLibrarySegments(t.Context(), "context builder", 1, 10)
	require.NoError(t, err)
	require.Len(t, limited, 2)
	assert.Len(t, limited[1].Segments, 1, "pagesPerBook caps the number of pages returned")

	capped, err := store.SearchLibrarySegments(t.Context(), "context builder", 3, 1)
	require.NoError(t, err)
	require.Len(t, capped, 1, "bookLimit caps the number of books returned")
	assert.Equal(t, cookbook.ID, capped[0].BookID)

	_, err = store.SearchLibrarySegments(t.Context(), "   ", 3, 10)
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
	empty, err := store.SearchLibrarySegments(t.Context(), "nonexistent_term", 3, 10)
	require.NoError(t, err)
	assert.Empty(t, empty)
}

func TestStoreValidatesBookPageAndSearchInputs(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, time.Now())
	require.NoError(t, err)

	_, err = store.SaveBookSegments(t.Context(), book.ID, nil, 1, time.Now())
	assert.ErrorIs(t, err, library.ErrInvalidSegmentBatch)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{pageSegment(2, "")}, 1, time.Now())
	assert.ErrorIs(t, err, library.ErrInvalidSegmentBatch)
	_, err = store.SearchBookSegments(t.Context(), book.ID, "   ", 20)
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
	_, err = store.SearchBookSegments(t.Context(), "missing", "query", 20)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestStoreRenamesBookDisplayNameIndependentlyOfFileName(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()

	book, err := store.Import(t.Context(), "book-1", "/tmp/Go Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	assert.Equal(t, "Go Guide", book.Display())
	assert.Empty(t, book.DisplayName)

	renamed, err := store.Rename(t.Context(), book.ID, "  Real Title  ", now.Add(time.Minute))
	require.NoError(t, err)
	assert.Equal(t, "Real Title", renamed.DisplayName)
	assert.Equal(t, "Go Guide", renamed.Title, "title still tracks the original file name")
	assert.Equal(t, "Real Title", renamed.Display())

	relinked, err := store.Relink(t.Context(), book.ID, "/new/Different Name.pdf", "hash-2", 11, now.Add(2*time.Minute))
	require.NoError(t, err)
	assert.Equal(t, "Different Name", relinked.Title)
	assert.Equal(t, "Real Title", relinked.DisplayName, "relink must not clobber a user-edited display name")
	assert.Equal(t, "Real Title", relinked.Display())

	_, err = store.Rename(t.Context(), book.ID, "   ", now.Add(3*time.Minute))
	assert.ErrorIs(t, err, library.ErrInvalidDisplayName)
	_, err = store.Rename(t.Context(), book.ID, strings.Repeat("あ", library.MaxDisplayNameLength), now.Add(4*time.Minute))
	require.NoError(t, err, "a name of exactly the maximum length is accepted")
	_, err = store.Rename(t.Context(), book.ID, strings.Repeat("あ", library.MaxDisplayNameLength+1), now.Add(4*time.Minute))
	assert.ErrorIs(t, err, library.ErrInvalidDisplayName)
	_, err = store.Rename(t.Context(), "missing", "ignored", now.Add(5*time.Minute))
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestStoreValidatesUpdatesAndMissingBooks(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })

	_, err = store.Get(t.Context(), "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	assert.ErrorIs(t, store.SaveReadingPosition(t.Context(), "missing", 0, 0, "", time.Now()), library.ErrInvalidReadingPosition)
	assert.ErrorIs(t, store.SaveReadingPosition(t.Context(), "missing", 1, 1, "", time.Now()), library.ErrBookNotFound)
	assert.ErrorIs(t, store.SaveBindingDirection(t.Context(), "missing", library.BindingRightToLeft, time.Now()), library.ErrBookNotFound)
	assert.ErrorIs(t, store.MarkCoverFailed(t.Context(), "missing", time.Now()), library.ErrBookNotFound)
}

func TestStoreGetManyReturnsExistingBooksByID(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()

	first, err := store.Import(t.Context(), "book-1", "/tmp/First.pdf", "hash-1", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	second, err := store.Import(t.Context(), "book-2", "/tmp/Second.epub", "hash-2", library.BookFormatEPUB, 20, now)
	require.NoError(t, err)
	require.NoError(t, store.SaveReadingPosition(t.Context(), second.ID, 3, 5, "epubcfi(/6/4)", now))

	books, err := store.GetMany(t.Context(), []string{second.ID, "missing", first.ID, second.ID})
	require.NoError(t, err)
	require.Len(t, books, 2)
	assert.Equal(t, "First", books[first.ID].Title)
	assert.Equal(t, library.BookFormatEPUB, books[second.ID].Format)
	assert.Equal(t, 3, books[second.ID].LastPage)
	assert.Equal(t, "epubcfi(/6/4)", books[second.ID].LastCFI)

	empty, err := store.GetMany(t.Context(), nil)
	require.NoError(t, err)
	assert.Empty(t, empty)
}

func TestStorePersistsBookFormatAndRejectsUnknownFormat(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()

	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	assert.Equal(t, library.BookFormatPDF, book.Format)

	fetched, err := store.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, library.BookFormatPDF, fetched.Format)

	books, err := store.List(t.Context())
	require.NoError(t, err)
	require.Len(t, books, 1)
	assert.Equal(t, library.BookFormatPDF, books[0].Format)

	_, err = store.Import(t.Context(), "book-2", "/tmp/Other.bin", "hash-2", "mobi", 10, now)
	assert.Error(t, err)
}

func TestStoreReopeningAppliesFormatMigrationIdempotently(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	store, err := openStore(path)
	require.NoError(t, err)
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })

	var version int
	require.NoError(t, store.DB().QueryRowContext(t.Context(), "SELECT MAX(version_id) FROM goose_db_version").Scan(&version))
	assert.Equal(t, latestMigrationVersion(t), version)

	var defaultValue string
	require.NoError(t, store.DB().QueryRowContext(t.Context(),
		"SELECT dflt_value FROM pragma_table_info('books') WHERE name = 'format'",
	).Scan(&defaultValue))
	assert.Contains(t, defaultValue, "pdf", "format column must default to pdf so legacy rows remain readable")
}

func TestStoreNewDefersDatabaseCreationUntilConnect(t *testing.T) {
	directory := filepath.Join(t.TempDir(), "Glint")
	path := filepath.Join(directory, "library.sqlite3")

	store := library.New(path)
	t.Cleanup(func() { _ = store.Close() })
	assert.NoDirExists(t, directory)
	require.NoError(t, store.Close())

	require.NoError(t, store.Connect())
	assert.FileExists(t, path)
	value, err := store.Setting(t.Context(), "missing")
	require.NoError(t, err)
	assert.Empty(t, value)

	db := store.DB()
	require.NoError(t, store.Connect())
	assert.Same(t, db, store.DB())
}

func TestStoreKeepsEPUBPlaceAndBindingDirection(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Date(2026, time.November, 28, 9, 0, 0, 0, time.UTC)
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.epub", "hash-1", "epub", 120, now)
	require.NoError(t, err)
	assert.Equal(t, library.BindingLeftToRight, book.BindingDirection)

	require.NoError(t, store.SaveBindingDirection(t.Context(), book.ID, library.BindingRightToLeft, now))
	book, err = store.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, 1, book.LastPage)
	assert.Equal(t, library.BindingRightToLeft, book.BindingDirection)

	require.NoError(t, store.SaveReadingPosition(t.Context(), book.ID, 3, 9, "epubcfi(/6/6!/4/2/1:10)", now))
	book, err = store.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, 3, book.LastPage)
	assert.Equal(t, "epubcfi(/6/6!/4/2/1:10)", book.LastCFI)
	assert.Equal(t, library.BindingRightToLeft, book.BindingDirection, "saving the position keeps the binding direction")

	assert.ErrorIs(t, store.SaveReadingPosition(t.Context(), book.ID, 3, 9, "not a cfi", now), library.ErrInvalidReadingPosition)
	assert.ErrorIs(t, store.SaveBindingDirection(t.Context(), book.ID, "ttb", now), library.ErrInvalidBindingDirection)

	assert.Empty(t, book.PageLayout, "a book follows the default layout until it is switched")
	require.NoError(t, store.SavePageLayout(t.Context(), book.ID, library.PageLayoutSpread, now))
	book, err = store.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, library.PageLayoutSpread, book.PageLayout)
	assert.Equal(t, library.BindingRightToLeft, book.BindingDirection, "saving the layout keeps the binding direction")
	require.NoError(t, store.SaveReadingPosition(t.Context(), book.ID, 4, 9, "", now))
	book, err = store.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, library.PageLayoutSpread, book.PageLayout, "saving the position keeps the layout")
	assert.ErrorIs(t, store.SavePageLayout(t.Context(), book.ID, "", now), library.ErrInvalidPageLayout)

	require.NoError(t, store.SaveSettingResettingPageLayouts(t.Context(), "reader.pageLayout", "single"))
	book, err = store.Get(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Empty(t, book.PageLayout, "saving the default brings the book back to it")
	assert.Equal(t, library.BindingRightToLeft, book.BindingDirection, "resetting the layout keeps the binding direction")
	value, err := store.Setting(t.Context(), "reader.pageLayout")
	require.NoError(t, err)
	assert.Equal(t, "single", value)
	assert.ErrorIs(t, store.SavePageLayout(t.Context(), "missing", library.PageLayoutSingle, now), library.ErrBookNotFound)

	require.NoError(t, store.Remove(t.Context(), book.ID))
	var states int
	require.NoError(t, store.DB().QueryRowContext(t.Context(), "SELECT COUNT(*) FROM book_reading_states").Scan(&states))
	assert.Zero(t, states)
}

func TestStoreRecordsSourceStatAndResetsCover(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	require.NoError(t, store.SaveCover(ctx, book.ID, "/tmp/cover.png", now))
	require.NoError(t, store.ResetCover(ctx, book.ID, now))
	modified := time.Date(2026, time.November, 29, 18, 0, 1, 123, time.FixedZone("JST", 9*60*60))
	require.NoError(t, store.RecordSourceStat(ctx, book.ID, 20, modified, now))

	saved, err := store.Get(ctx, book.ID)
	require.NoError(t, err)
	assert.Equal(t, "pending", saved.CoverThumbnailStatus)
	assert.Empty(t, saved.CoverThumbnailPath)
	assert.EqualValues(t, 20, saved.SizeBytes)
	assert.Equal(t, "2026-11-29T09:00:01.000000123Z", saved.SourceModTime)
}

func TestStoreRelinkKeepsTheCoverOfTheSameFile(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	require.NoError(t, store.SaveCover(ctx, book.ID, "/tmp/cover.png", now))

	relinked, err := store.Relink(ctx, book.ID, "/moved/Guide.pdf", "hash", 20, now.Add(time.Minute))
	require.NoError(t, err)
	assert.Equal(t, "/tmp/cover.png", relinked.CoverThumbnailPath)
	assert.Equal(t, "ready", relinked.CoverThumbnailStatus)
}

func openStore(path string) (*library.Store, error) {
	store := library.New(path)
	if err := store.Connect(); err != nil {
		return nil, err
	}
	return store, nil
}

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
