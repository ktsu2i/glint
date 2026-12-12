package books_test

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

// The list benchmarks measure listing a large shelf. Each book has
// benchListPages short indexed pages, since List only counts them.
//
//	go test ./internal/books -run '^$' -bench List
//
// GLINT_BENCH_BOOKS picks the library sizes (default "100,1000").

const benchListPages = 300

func BenchmarkReaderList(b *testing.B) {
	for _, size := range benchLibrarySizes(b) {
		b.Run("books="+strconv.Itoa(size), func(b *testing.B) {
			lib := seedBenchShelf(b, size)
			reader := books.NewReader(lib.store)
			filters := []struct {
				name   string
				filter books.ShelfFilter
			}{
				{"all", books.ShelfFilter{}},
				{"collection", books.ShelfFilter{CollectionID: lib.collectionID}},
				{"unread-epub", books.ShelfFilter{Status: books.StatusUnread, Format: library.BookFormatEPUB}},
			}
			for _, f := range filters {
				b.Run(f.name, func(b *testing.B) {
					for b.Loop() {
						_, err := reader.List(b.Context(), f.filter)
						require.NoError(b, err)
					}
				})
			}
		})
	}
}

func BenchmarkServiceList(b *testing.B) {
	for _, size := range benchLibrarySizes(b) {
		b.Run("books="+strconv.Itoa(size), func(b *testing.B) {
			lib := seedBenchShelf(b, size)
			// The first List copies every source into the data directory, as the app does once.
			_, err := lib.service.List(b.Context())
			require.NoError(b, err)
			for b.Loop() {
				_, err := lib.service.List(b.Context())
				require.NoError(b, err)
			}
		})
	}
}

func benchLibrarySizes(b *testing.B) []int {
	b.Helper()
	spec := os.Getenv("GLINT_BENCH_BOOKS")
	if spec == "" {
		spec = "100,1000"
	}
	var sizes []int
	for field := range strings.SplitSeq(spec, ",") {
		size, err := strconv.Atoi(strings.TrimSpace(field))
		require.NoErrorf(b, err, "GLINT_BENCH_BOOKS: invalid size %q", field)
		require.Positivef(b, size, "GLINT_BENCH_BOOKS: invalid size %q", field)
		sizes = append(sizes, size)
	}
	return sizes
}

type benchShelf struct {
	store        *library.Store
	service      *books.Service
	collectionID int64
}

// seedBenchShelf fills a fresh library with books whose source files exist,
// alternating PDF and EPUB, and puts every other book in one collection.
func seedBenchShelf(b *testing.B, size int) benchShelf {
	b.Helper()
	ctx := b.Context()
	root := b.TempDir()
	dataDir := filepath.Join(root, "data")
	sources := filepath.Join(root, "sources")
	for _, dir := range []string{dataDir, sources} {
		require.NoError(b, os.MkdirAll(dir, 0o700))
	}
	store := library.New(filepath.Join(dataDir, "library.sqlite3"))
	require.NoError(b, store.Connect())
	b.Cleanup(func() { _ = store.Close() })
	service := books.New(store, dataDir)
	collection, err := service.CreateCollection(ctx, "Half")
	require.NoError(b, err)

	now := time.Now()
	for i := range size {
		id := "book-" + strconv.Itoa(i)
		format := library.BookFormatPDF
		if i%2 == 1 {
			format = library.BookFormatEPUB
		}
		source := filepath.Join(sources, id+"."+format)
		require.NoError(b, os.WriteFile(source, []byte(id), 0o600))
		_, err := store.Import(ctx, id, source, "hash-"+id, format, int64(len(id)), now)
		require.NoError(b, err)
		for first := 1; first <= benchListPages; first += 50 {
			segments := make([]library.BookSegment, 0, 50)
			for page := first; page < first+50 && page <= benchListPages; page++ {
				segment := pdfSegment(page, "page "+strconv.Itoa(page))
				segment.Kind = library.SegmentKindPage
				segments = append(segments, segment)
			}
			_, err := store.SaveBookSegments(ctx, id, segments, benchListPages, now)
			require.NoError(b, err)
		}
		if i%2 == 0 {
			require.NoError(b, service.AddBookToCollection(ctx, collection.ID, id))
		}
	}
	return benchShelf{store: store, service: service, collectionID: collection.ID}
}
