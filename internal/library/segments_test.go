package library_test

import (
	"database/sql"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/sqlite"
	"github.com/ktsu2i/glint/migrations"
)

func pageSegment(pageNumber int, text string) library.BookSegment {
	return library.BookSegment{
		Ordinal:  pageNumber,
		Kind:     library.SegmentKindPage,
		Location: pageLocation(pageNumber),
		Text:     text,
	}
}

func requireFTSInSync(t *testing.T, store *library.Store) {
	t.Helper()
	execSQL(t, store.DB(), "INSERT INTO book_segments_fts (book_segments_fts, rank) VALUES ('integrity-check', 1)")
}

func execSQL(t *testing.T, db *sql.DB, query string) {
	t.Helper()
	_, err := db.ExecContext(t.Context(), query)
	require.NoError(t, err)
}

func TestFTSIndexFollowsPageInsertsUpdatesAndDeletes(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "Goroutines and channels"),
		pageSegment(2, "Mutexes guard shared state"),
	}, 2, now)
	require.NoError(t, err)
	requireFTSInSync(t, store)

	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "Select statements multiplex channels"),
	}, 2, now)
	require.NoError(t, err)
	requireFTSInSync(t, store)
	stale, err := store.SearchBookSegments(t.Context(), book.ID, "goroutines", 20)
	require.NoError(t, err)
	assert.Empty(t, stale, "rewritten page text must leave the index")
	fresh, err := store.SearchBookSegments(t.Context(), book.ID, "multiplex", 20)
	require.NoError(t, err)
	require.Len(t, fresh, 1)
	assert.Equal(t, 1, fresh[0].Ordinal)

	_, err = store.Relink(t.Context(), book.ID, "/tmp/Guide.pdf", "hash-2", 11, now)
	require.NoError(t, err)
	requireFTSInSync(t, store)

	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{pageSegment(1, "Mutexes again")}, 1, now)
	require.NoError(t, err)
	require.NoError(t, store.Remove(t.Context(), book.ID))
	requireFTSInSync(t, store)
	hits, err := store.SearchLibrarySegments(t.Context(), "mutexes", 3, 10)
	require.NoError(t, err)
	assert.Empty(t, hits, "cascaded page deletes must leave the index")
}

func TestSearchMatchesJapaneseShortTermsAndCaseInsensitively(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "Go の並行処理では goroutine を使う。"),
		pageSegment(2, "並列と並行は違う。I/O を待つ。"),
		pageSegment(3, "HTTP Server の実装"),
	}, 3, now)
	require.NoError(t, err)

	cases := []struct {
		query string
		pages []int
	}{
		{query: "並行処理", pages: []int{1}},
		{query: "並行", pages: []int{1, 2}},
		{query: "並行 goroutine", pages: []int{1}},
		{query: "GOROUTINE", pages: []int{1}},
		{query: "http server", pages: []int{3}},
		{query: "I/O", pages: []int{2}},
		{query: `"quoted"`, pages: nil},
	}
	for _, tc := range cases {
		t.Run(tc.query, func(t *testing.T) {
			results, err := store.SearchBookSegments(t.Context(), book.ID, tc.query, 20)
			require.NoError(t, err)
			var pages []int
			for _, result := range results {
				pages = append(pages, result.Ordinal)
			}
			assert.ElementsMatch(t, tc.pages, pages)
		})
	}
}

func TestSearchTreatsFullWidthAndHalfWidthFormsAlike(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "ＡＰＩ の設計"),
		pageSegment(2, "ｇｏ で書く"),
		pageSegment(3, "ｶﾀｶﾅ と ＨＴＴＰ／２"),
		pageSegment(4, "API と go の話"),
	}, 4, now)
	require.NoError(t, err)
	requireFTSInSync(t, store)

	cases := []struct {
		query string
		pages []int
	}{
		{query: "API", pages: []int{1, 4}},
		{query: "ａｐｉ", pages: []int{1, 4}},
		{query: "go", pages: []int{2, 4}},
		{query: "ＧＯ", pages: []int{2, 4}},
		{query: "カタカナ", pages: []int{3}},
		{query: "http/2", pages: []int{3}},
	}
	for _, tc := range cases {
		t.Run(tc.query, func(t *testing.T) {
			results, err := store.SearchBookSegments(t.Context(), book.ID, tc.query, 20)
			require.NoError(t, err)
			var pages []int
			for _, result := range results {
				pages = append(pages, result.Ordinal)
			}
			assert.ElementsMatch(t, tc.pages, pages)
		})
	}

	results, err := store.SearchBookSegments(t.Context(), book.ID, "api", 20)
	require.NoError(t, err)
	require.NotEmpty(t, results)
	assert.Contains(t, results[0].Excerpt, "API")
}

func TestSearchFoldsNonASCIICaseForShortTerms(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{
		pageSegment(1, "Äpfel und Öl"),
		pageSegment(2, "ΣΙΓΜΑ"),
		pageSegment(3, "plain ascii"),
	}, 3, now)
	require.NoError(t, err)

	cases := []struct {
		query string
		pages []int
	}{
		{query: "ä", pages: []int{1}},
		{query: "äp", pages: []int{1}},
		{query: "öL", pages: []int{1}},
		{query: "äpfel", pages: []int{1}},
		{query: "σι", pages: []int{2}},
		{query: "ς", pages: []int{2}},
		{query: "AS", pages: []int{3}},
	}
	for _, tc := range cases {
		t.Run(tc.query, func(t *testing.T) {
			results, err := store.SearchBookSegments(t.Context(), book.ID, tc.query, 20)
			require.NoError(t, err)
			var pages []int
			for _, result := range results {
				pages = append(pages, result.Ordinal)
			}
			assert.ElementsMatch(t, tc.pages, pages)
		})
	}
}

func TestCaseVariantsExpandOnlyNonASCIIRunes(t *testing.T) {
	assert.Equal(t, []string{"go"}, library.CaseVariants("go"))
	assert.ElementsMatch(t, []string{"äb", "Äb"}, library.CaseVariants("äb"))
	assert.ElementsMatch(t, []string{"σ", "ς", "Σ"}, library.CaseVariants("σ"))
}

func TestOpenNormalizesSegmentsSavedBeforeNFKC(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	db, closeDB := migrateOnly(t, path)
	execSQL(t, db, `INSERT INTO books (id, title, file_name, source_path, file_hash, size_bytes, imported_at, updated_at)
        VALUES ('book-1', 'Guide', 'Guide.pdf', '/tmp/Guide.pdf', 'hash-1', 10, 'now', 'now')`)
	execSQL(t, db, `INSERT INTO book_segments (book_id, ordinal, kind, location, text, updated_at)
        VALUES ('book-1', 1, 'page', 'page:1', 'ＡＰＩ リファレンス', 'now'),
               ('book-1', 2, 'page', 'page:2', 'already API', 'now')`)
	closeDB()

	store, err := openStore(path)
	require.NoError(t, err)
	requireFTSInSync(t, store)
	results, err := store.SearchBookSegments(t.Context(), "book-1", "api", 20)
	require.NoError(t, err)
	require.Len(t, results, 2)
	assert.Equal(t, "API リファレンス", results[0].Excerpt)
	form, err := store.Setting(t.Context(), library.SegmentTextFormSetting)
	require.NoError(t, err)
	assert.Equal(t, library.SegmentTextFormNFKC, form)
	require.NoError(t, store.Close())

	reopened, err := openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = reopened.Close() })
	requireFTSInSync(t, reopened)
}

func migrateOnly(t *testing.T, path string) (*sql.DB, func()) {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	require.NoError(t, err)
	require.NoError(t, sqlite.Migrate(t.Context(), db, migrations.FS))
	return db, func() { require.NoError(t, db.Close()) }
}

func TestSaveBookSegmentsRejectsInvalidSegments(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, time.Now())
	require.NoError(t, err)

	for name, segment := range map[string]library.BookSegment{
		"unknown kind":   {Ordinal: 1, Kind: "chapter", Location: "page:1"},
		"empty location": {Ordinal: 1, Kind: library.SegmentKindPage},
		"ordinal zero":   {Ordinal: 0, Kind: library.SegmentKindPage, Location: "page:0"},
		"past total":     {Ordinal: 3, Kind: library.SegmentKindPage, Location: "page:3"},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{segment}, 2, time.Now())
			assert.ErrorIs(t, err, library.ErrInvalidSegmentBatch)
		})
	}

	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{{
		Ordinal: 1, Kind: library.SegmentKindPage, Location: "page:1", HeadingPath: "  2章 > 2.1 節  ", Text: "Channels",
	}}, 2, time.Now())
	require.NoError(t, err)
	results, err := store.SearchBookSegments(t.Context(), book.ID, "channels", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, "2章 > 2.1 節", results[0].HeadingPath)
	assert.Equal(t, "page:1", results[0].Location)
}

func TestSaveBookSegmentsAcceptsSegmentsAtTheirLimits(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, time.Now())
	require.NoError(t, err)

	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{{
		Ordinal:     1,
		Kind:        library.SegmentKindPage,
		Location:    strings.Repeat("l", library.MaxSegmentLocationBytes),
		HeadingPath: strings.Repeat("h", library.MaxSegmentHeadingBytes),
		Text:        strings.Repeat("t", library.MaxSegmentTextBytes),
	}}, 1, time.Now())
	require.NoError(t, err)
}

func TestNormalizeBookSearchQueryAcceptsQueriesAtTheirLimits(t *testing.T) {
	_, _, err := library.NormalizeBookSearchQuery(strings.Repeat("a", library.MaxBookSearchRunes))
	require.NoError(t, err)
	_, terms, err := library.NormalizeBookSearchQuery(strings.Repeat("go ", library.MaxBookSearchTerms))
	require.NoError(t, err)
	assert.Len(t, terms, library.MaxBookSearchTerms)
	assert.Equal(t, "AZ", library.FoldCase("az"), "the ends of the ASCII lowercase range fold too")
}

func TestSearchExcerptStartsAtTheEarliestTermWithoutAPhraseMatch(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	_, err = store.Import(t.Context(), "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 1, now)
	require.NoError(t, err)
	filler := strings.Repeat("filler ", 50)
	text := filler + "beta " + filler + "alpha " + filler
	_, err = store.SaveBookSegments(t.Context(), "book", []library.BookSegment{pageSegment(1, text)}, 1, now)
	require.NoError(t, err)

	results, err := store.SearchBookSegments(t.Context(), "book", "alpha beta", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, library.SearchExcerpt(strings.TrimSpace(text), strings.Index(text, "beta")), results[0].Excerpt)
}

func TestSearchLibraryListsTiedSegmentsInReadingOrder(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	_, err = store.Import(t.Context(), "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 3, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), "book", []library.BookSegment{
		pageSegment(1, "go api"), pageSegment(2, "go api"), pageSegment(3, "go api"),
	}, 3, now)
	require.NoError(t, err)

	hits, err := store.SearchLibrarySegments(t.Context(), "go api", 3, 10)
	require.NoError(t, err)
	require.Len(t, hits, 1)
	ordinals := make([]int, 0, len(hits[0].Segments))
	for _, segment := range hits[0].Segments {
		ordinals = append(ordinals, segment.Ordinal)
	}
	assert.Equal(t, []int{1, 2, 3}, ordinals)
}

func TestFirstMissingOrdinalFindsTheEarliestGap(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })

	cases := map[string]struct {
		ordinals []int
		next     int
	}{
		"empty":            {ordinals: nil, next: 1},
		"contiguous":       {ordinals: []int{1, 2, 3}, next: 4},
		"gap in middle":    {ordinals: []int{1, 2, 4, 5}, next: 3},
		"missing first":    {ordinals: []int{2, 3}, next: 1},
		"multiple gaps":    {ordinals: []int{1, 3, 5}, next: 2},
		"single first one": {ordinals: []int{1}, next: 2},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			id := "book-" + name
			_, err := store.Import(t.Context(), id, "/tmp/"+id+".pdf", "hash-"+name, "pdf", 10, time.Now())
			require.NoError(t, err)
			segments := make([]library.BookSegment, 0, len(tc.ordinals))
			for _, ordinal := range tc.ordinals {
				segments = append(segments, pageSegment(ordinal, "text"))
			}
			if len(segments) > 0 {
				_, err = store.SaveBookSegments(t.Context(), id, segments, 10, time.Now())
				require.NoError(t, err)
			}
			next, err := store.FirstMissingOrdinal(t.Context(), id)
			require.NoError(t, err)
			assert.Equal(t, tc.next, next)
		})
	}
}

func TestSearchTreatsNULAsATermSeparator(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 1, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(t.Context(), book.ID, []library.BookSegment{pageSegment(1, "Goroutines and channels")}, 1, now)
	require.NoError(t, err)

	results, err := store.SearchBookSegments(t.Context(), book.ID, "goroutines\x00channels", 20)
	require.NoError(t, err)
	require.Len(t, results, 1)
	_, err = store.SearchBookSegments(t.Context(), book.ID, "\x00", 20)
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
}

func TestSearchLimitsAndRanking(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()

	for _, book := range []struct {
		id    string
		pages []library.BookSegment
	}{
		{"b", []library.BookSegment{pageSegment(1, "go api")}},
		{"a", []library.BookSegment{pageSegment(1, "go api")}},
		{"c", []library.BookSegment{pageSegment(1, "api api api go go go")}},
		{"d", []library.BookSegment{pageSegment(1, "api before go"), pageSegment(2, "go api")}},
		{"e", []library.BookSegment{pageSegment(1, "go api")}},
	} {
		_, err := store.Import(ctx, book.id, "/tmp/Guide.pdf", book.id, library.BookFormatPDF, 10, now)
		require.NoError(t, err)
		_, err = store.SaveBookSegments(ctx, book.id, book.pages, len(book.pages), now)
		require.NoError(t, err)
	}

	pages, err := store.SearchBookSegments(ctx, "d", "go api", 0)
	require.NoError(t, err)
	assert.Len(t, pages, 2)
	pages, err = store.SearchBookSegments(ctx, "d", "go api", 1000)
	require.NoError(t, err)
	assert.Len(t, pages, 2)
	pages, err = store.SearchBookSegments(ctx, "d", "go api", 1)
	require.NoError(t, err)
	require.Len(t, pages, 1)
	assert.Equal(t, 2, pages[0].Ordinal)

	execSQL(t, store.DB(), "DROP TRIGGER book_segments_fts_update")
	execSQL(t, store.DB(), "UPDATE book_segments SET text = 'go elsewhere' WHERE book_id = 'e'")
	hits, err := store.SearchLibrarySegments(ctx, "go api", 0, 0)
	require.NoError(t, err)
	require.Len(t, hits, 4)
	assert.Equal(t, []string{"d", "c", "a", "b"}, []string{hits[0].BookID, hits[1].BookID, hits[2].BookID, hits[3].BookID})
	assert.Equal(t, 2, hits[0].Segments[0].Ordinal)

	hits, err = store.SearchLibrarySegments(ctx, "go api", 99, 999)
	require.NoError(t, err)
	assert.Len(t, hits, 4)
	_, err = store.SearchLibrarySegments(ctx, strings.Repeat("go ", library.MaxBookSearchTerms+1), 0, 0)
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
}

func TestSearchExcerptUsesRuneOffsets(t *testing.T) {
	before := strings.Repeat("先", 100)
	after := strings.Repeat("後", 180)
	text := before + "検索" + after
	assert.Equal(t, "…"+strings.Repeat("先", 55)+"検索"+strings.Repeat("後", 123)+"…", library.SearchExcerpt(text, len(before)))
	assert.Equal(t, "…"+strings.Repeat("後", 180), library.SearchExcerpt(text, len(text)))
	assert.Equal(t, before+"検索"+strings.Repeat("後", 78)+"…", library.SearchExcerpt(text, 0))
	assert.Equal(t, "spine:0", library.SpineLocation(0))
}

func pageLocation(pageNumber int) string {
	return "page:" + strconv.Itoa(pageNumber)
}

func TestSearchLibraryKeepsTheBestRankedSegmentsPastTheRowCeiling(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	filler := strings.Repeat("padding words around it ", 20)

	// More long, weakly matching pages than the ceiling, imported before the one strong match.
	pages := library.LibraryMatchRowCeiling + 10
	_, err = store.Import(ctx, "a-weak", "/tmp/Weak.pdf", "hash-weak", "pdf", 1, now)
	require.NoError(t, err)
	for first := 1; first <= pages; first += 50 {
		batch := make([]library.BookSegment, 0, 50)
		for page := first; page < first+50 && page <= pages; page++ {
			batch = append(batch, pageSegment(page, filler+"zettelkasten"+filler))
		}
		_, err = store.SaveBookSegments(ctx, "a-weak", batch, pages, now)
		require.NoError(t, err)
	}
	_, err = store.Import(ctx, "b-strong", "/tmp/Strong.pdf", "hash-strong", "pdf", 1, now)
	require.NoError(t, err)
	_, err = store.SaveBookSegments(ctx, "b-strong", []library.BookSegment{
		pageSegment(1, "zettelkasten zettelkasten zettelkasten it"),
	}, 1, now)
	require.NoError(t, err)

	hits, err := store.SearchLibrarySegments(ctx, "zettelkasten", 3, 10)
	require.NoError(t, err)
	require.Len(t, hits, 2)
	assert.Equal(t, "a-weak", hits[0].BookID)
	assert.Equal(t, library.LibraryMatchRowCeiling-1, hits[0].TotalMatches)
	assert.Equal(t, "b-strong", hits[1].BookID)
	assert.Equal(t, 3, hits[1].TotalMatches)
	assert.Equal(t, "zettelkasten zettelkasten zettelkasten it", hits[1].Segments[0].Excerpt)

	// A short term needs LIKE, so the rows past the ceiling must still be cut by rank, not by book ID.
	hits, err = store.SearchLibrarySegments(ctx, "zettelkasten it", 3, 10)
	require.NoError(t, err)
	require.Len(t, hits, 2)
	assert.Equal(t, "b-strong", hits[1].BookID)
}

func TestSearchBookSkipsOtherBooksInsideItsSegmentRange(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	for _, id := range []string{"reading", "other", "unindexed"} {
		_, err = store.Import(ctx, id, "/tmp/"+id+".pdf", "hash-"+id, "pdf", 1, now)
		require.NoError(t, err)
	}

	// Indexing that pauses and resumes interleaves the segment IDs of two books.
	save := func(bookID string, page int, text string) {
		t.Helper()
		_, err := store.SaveBookSegments(ctx, bookID, []library.BookSegment{pageSegment(page, text)}, 3, now)
		require.NoError(t, err)
	}
	save("reading", 1, "goroutines start here")
	save("other", 1, "goroutines elsewhere")
	save("other", 2, "more goroutines elsewhere")
	save("reading", 3, "goroutines end here")

	pages, err := store.SearchBookSegments(ctx, "reading", "goroutines", 20)
	require.NoError(t, err)
	ordinals := make([]int, len(pages))
	for i, page := range pages {
		ordinals[i] = page.Ordinal
	}
	assert.ElementsMatch(t, []int{1, 3}, ordinals)

	pages, err = store.SearchBookSegments(ctx, "unindexed", "goroutines", 20)
	require.NoError(t, err)
	assert.Empty(t, pages)
}

func TestCompactSpacesTrimsASingleTrailingSpace(t *testing.T) {
	assert.Equal(t, "go api", library.CompactSpaces("go api "))
	assert.Equal(t, "go api", library.CompactSpaces("go api"))
	assert.Empty(t, library.CompactSpaces(""))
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
