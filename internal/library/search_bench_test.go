package library_test

import (
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

// The search benchmarks run against a synthetic library of generated pages.
// Seeding a large library takes a while, so each one is written once to
// GLINT_BENCH_CACHE (default: <user cache dir>/glint-bench) and reused.
// Delete that directory after changing the generator or the schema.
//
//	go test ./internal/library -run '^$' -bench Search -benchtime 20x
//
// GLINT_BENCH_BOOKS picks the library sizes (default "100,1000").

const (
	benchPagesPerBook = 300
	benchBigBookPages = 2_000
	benchBigBookID    = "big-book"
	// Bump when the generated text changes, so stale caches are not reused.
	benchGeneratorVersion = 1
)

// Query terms the generator plants at known rates.
const (
	benchCommonTerm = "goroutine"    // about one English page in five
	benchRareTerm   = "zettelkasten" // about one page in ten thousand
	benchMissing    = "qwertyuiop"
	benchShortJA    = "関数" // two runes: too short for the trigram index
	benchShortASCII = "go" // two runes, and a substring of many words
)

var benchEnglishWords = strings.Fields(`
the of and to in is that for it as with was on be by this are from or have an
not which but all were when we there can more one about their if what so out up
into time some them other than then could these two may first any like now only
its over also after use how our work well way even new because good does going
ago long great through where much before should right between world system data
value type error return function method interface channel concurrent memory
buffer request response server client handler context cancel deadline timeout
package module import export test benchmark profile allocation garbage pointer
struct field slice map string integer float boolean constant variable scope
closure loop range index query result record table column schema migration
reader writer stream file path directory process thread signal event message
queue worker pool batch cache store engine parser token syntax tree node graph
`)

var benchJapaneseWords = strings.Fields(`
これは それは ここで そして しかし つまり たとえば 一方で 最初に 次に 最後に
変数 型 値 配列 構造体 引数 戻り値 例外 処理 実行 並行 並列 通信 設計 実装
読者 本書 章 節 図 表 例 説明 理解 注意 重要 基本 応用 方法 手順 結果 原因
データ サーバー クライアント リクエスト レスポンス エラー メモリ ファイル
テスト モジュール パッケージ インターフェース チャネル コンテキスト キャッシュ
する できる なる ある いる 使う 書く 読む 返す 呼ぶ 渡す 待つ 止める 動く
`)

func BenchmarkSearchLibrarySegments(b *testing.B) {
	queries := []struct{ name, query string }{
		{"common", benchCommonTerm},
		{"rare", benchRareTerm},
		{"missing", benchMissing},
		{"two-terms", "concurrent channel"},
		{"short-ja", benchShortJA},
		{"short-ascii", benchShortASCII},
	}
	for _, books := range benchLibrarySizes(b) {
		b.Run("books="+strconv.Itoa(books), func(b *testing.B) {
			store := openBenchLibrary(b, books)
			for _, q := range queries {
				b.Run(q.name, func(b *testing.B) {
					for b.Loop() {
						_, err := store.SearchLibrarySegments(b.Context(), q.query, 0, 0)
						require.NoError(b, err)
					}
				})
			}
		})
	}
}

func BenchmarkSearchBookSegments(b *testing.B) {
	queries := []struct{ name, query string }{
		{"common", benchCommonTerm},
		{"rare", benchRareTerm},
		{"missing", benchMissing},
		{"short-ascii", benchShortASCII},
	}
	for _, books := range benchLibrarySizes(b) {
		b.Run("books="+strconv.Itoa(books), func(b *testing.B) {
			store := openBenchLibrary(b, books)
			for _, q := range queries {
				b.Run(q.name, func(b *testing.B) {
					for b.Loop() {
						_, err := store.SearchBookSegments(b.Context(), benchBigBookID, q.query, 50)
						require.NoError(b, err)
					}
				})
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

// openBenchLibrary opens the cached synthetic library with the given number of
// regular books plus one big book, seeding it first if it is not cached yet.
func openBenchLibrary(b *testing.B, books int) *library.Store {
	b.Helper()
	dir := os.Getenv("GLINT_BENCH_CACHE")
	if dir == "" {
		cache, err := os.UserCacheDir()
		require.NoError(b, err)
		dir = filepath.Join(cache, "glint-bench")
	}
	path := filepath.Join(dir, fmt.Sprintf("library-v%d-books%d-pages%d.sqlite3", benchGeneratorVersion, books, benchPagesPerBook))
	if _, err := os.Stat(path); err != nil {
		seedBenchLibrary(b, path, books)
	}
	store, err := openStore(path)
	require.NoError(b, err)
	b.Cleanup(func() { _ = store.Close() })
	return store
}

func seedBenchLibrary(b *testing.B, path string, books int) {
	b.Helper()
	started := time.Now()
	partial := path + ".partial"
	for _, suffix := range []string{"", "-wal", "-shm"} {
		_ = os.Remove(partial + suffix)
	}
	store, err := openStore(partial)
	require.NoError(b, err)
	gen := newBenchTextGenerator(int64(books))
	now := time.Now()
	for i := range books {
		japanese := i%2 == 1
		seedBenchBook(b, store, gen, "book-"+strconv.Itoa(i), benchPagesPerBook, japanese, now)
	}
	seedBenchBook(b, store, gen, benchBigBookID, benchBigBookPages, false, now)
	require.NoError(b, store.Close())
	require.NoError(b, os.Rename(partial, path))
	b.Logf("seeded %s in %s", filepath.Base(path), time.Since(started).Round(time.Second))
}

func seedBenchBook(b *testing.B, store *library.Store, gen *benchTextGenerator, id string, pages int, japanese bool, now time.Time) {
	b.Helper()
	ctx := b.Context()
	_, err := store.Import(ctx, id, "/bench/"+id+".pdf", "hash-"+id, library.BookFormatPDF, 1, now)
	require.NoError(b, err)
	const batch = 50
	for first := 1; first <= pages; first += batch {
		segments := make([]library.BookSegment, 0, batch)
		for page := first; page < first+batch && page <= pages; page++ {
			segments = append(segments, pageSegment(page, gen.page(japanese)))
		}
		_, err := store.SaveBookSegments(ctx, id, segments, pages, now)
		require.NoError(b, err)
	}
}

// benchTextGenerator writes deterministic pages of about 2 KB. Words follow a
// Zipf distribution, and the benchmark query terms are planted at fixed rates.
type benchTextGenerator struct {
	rand     *rand.Rand
	english  *rand.Zipf
	japanese *rand.Zipf
}

func newBenchTextGenerator(seed int64) *benchTextGenerator {
	r := rand.New(rand.NewSource(seed))
	return &benchTextGenerator{
		rand:     r,
		english:  rand.NewZipf(r, 1.1, 2, uint64(len(benchEnglishWords)-1)),
		japanese: rand.NewZipf(r, 1.1, 2, uint64(len(benchJapaneseWords)-1)),
	}
}

func (g *benchTextGenerator) page(japanese bool) string {
	var text strings.Builder
	if japanese {
		for text.Len() < 2_000 {
			for range 4 + g.rand.Intn(6) {
				text.WriteString(benchJapaneseWords[g.japanese.Uint64()])
			}
			text.WriteString("。")
		}
		if g.rand.Intn(10) < 3 {
			text.WriteString("ここで" + benchShortJA + "を呼ぶ。")
		}
	} else {
		for text.Len() < 2_000 {
			text.WriteString(benchEnglishWords[g.english.Uint64()])
			text.WriteByte(' ')
		}
		if g.rand.Intn(5) == 0 {
			text.WriteString("a " + benchCommonTerm + " runs. ")
		}
	}
	if g.rand.Intn(10_000) == 0 {
		text.WriteString(benchRareTerm)
	}
	return text.String()
}
