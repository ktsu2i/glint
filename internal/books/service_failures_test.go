package books_test

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

func (h *harness) execSQL(query string) {
	h.t.Helper()
	db, err := sql.Open("sqlite", filepath.Join(h.dataDir, "library.sqlite3"))
	require.NoError(h.t, err)
	defer func() { _ = db.Close() }()
	_, err = db.ExecContext(h.t.Context(), query)
	require.NoError(h.t, err)
}

func (h *harness) rejectWrite(name, action, table string) {
	h.t.Helper()
	h.execSQL(fmt.Sprintf("CREATE TRIGGER %s BEFORE %s ON %s BEGIN SELECT RAISE(ABORT, '%s'); END", name, action, table, name))
}

func TestBookServiceReportsMissingBooksAndDatabaseFailures(t *testing.T) {
	h := newHarness(t)
	s := h.service
	ctx := t.Context()
	path := h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")

	_, err := s.Open(ctx, "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.Get(ctx, "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.Relink(ctx, "missing", path)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.Relink(ctx, "missing", "invalid.txt")
	assert.ErrorIs(t, err, books.ErrUnsupportedBookFormat)
	_, err = s.AddBookmark(ctx, "missing", library.NewBookmark{})
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.AddHighlight(ctx, "missing", library.NewHighlight{})
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.SaveSegments(ctx, "missing", nil, 0)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.SearchLibrary(ctx, " ")
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)

	require.NoError(t, h.store.Close())
	_, err = s.Import(ctx, path)
	assert.ErrorContains(t, err, "get book")
	_, err = s.List(ctx)
	assert.ErrorContains(t, err, "list books")
	_, err = s.PendingIndexTargets(ctx)
	assert.ErrorContains(t, err, "list books")
}

func TestImportRemovesCopiesAfterFailedDatabaseWrite(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	content := "%PDF-1.7\nfixture"
	path := h.writePDF("Guide.pdf", content)
	h.rejectWrite("import_failure", "INSERT", "books")

	_, err := h.service.Import(ctx, path)
	assert.ErrorContains(t, err, "import_failure")
	files, err := os.ReadDir(h.service.BooksDirectory())
	require.NoError(t, err)
	assert.Empty(t, files)
	h.execSQL("DROP TRIGGER import_failure")
	original := h.importBook(path).Book

	h.rejectWrite("import_failure", "INSERT", "books")
	_, err = h.service.Import(ctx, h.writePDF("Renamed.pdf", content))
	assert.ErrorContains(t, err, "import_failure")
	assert.NoFileExists(t, filepath.Join(h.service.BookDirectory(original.ID), "Renamed.pdf"))
	_, err = h.service.Import(ctx, path)
	assert.ErrorContains(t, err, "import_failure")
	assert.FileExists(t, original.SourcePath)

	h.execSQL("DROP TRIGGER import_failure")
	require.NoError(t, os.RemoveAll(h.service.BooksDirectory()))
	require.NoError(t, os.WriteFile(h.service.BooksDirectory(), nil, 0o600))
	_, err = h.service.Import(ctx, path)
	assert.ErrorContains(t, err, "create book directory")
	_, err = h.service.Relink(ctx, original.ID, path)
	assert.ErrorContains(t, err, "create book directory")
}

func TestBookServiceReportsFailedBookUpdates(t *testing.T) {
	for _, test := range []struct {
		name   string
		action string
		call   func(*harness, library.Book) error
	}{
		{"cover reset on open", "UPDATE OF cover_thumbnail_status", func(h *harness, book library.Book) error {
			_, err := h.service.Open(h.t.Context(), book.ID)
			return err
		}},
		{"cover reset on list", "UPDATE OF cover_thumbnail_status", func(h *harness, _ library.Book) error {
			_, err := h.service.List(h.t.Context())
			return err
		}},
		{"cover reset on search", "UPDATE OF cover_thumbnail_status", func(h *harness, _ library.Book) error {
			_, err := h.service.SearchLibrary(h.t.Context(), "fixture")
			return err
		}},
		{"mark opened", "UPDATE OF last_opened_at", func(h *harness, book library.Book) error {
			_, err := h.service.Open(h.t.Context(), book.ID)
			return err
		}},
		{"delete", "DELETE", func(h *harness, book library.Book) error {
			return h.service.Remove(h.t.Context(), book.ID)
		}},
		{"relink", "UPDATE OF source_path", func(h *harness, book library.Book) error {
			_, err := h.service.Relink(h.t.Context(), book.ID, h.writePDF("New.pdf", "%PDF-1.7\nnew"))
			return err
		}},
		{"record imported file", "UPDATE OF source_mod_time", func(h *harness, _ library.Book) error {
			_, err := h.service.Import(h.t.Context(), h.writePDF("New.pdf", "%PDF-1.7\nnew"))
			return err
		}},
		{"record refreshed file", "UPDATE OF source_mod_time", func(h *harness, book library.Book) error {
			info, err := os.Stat(book.SourcePath)
			require.NoError(h.t, err)
			changed := info.ModTime().Add(time.Minute)
			require.NoError(h.t, os.Chtimes(book.SourcePath, changed, changed))
			_, err = h.service.Open(h.t.Context(), book.ID)
			return err
		}},
		{"refresh changed file", "UPDATE OF source_path", func(h *harness, book library.Book) error {
			require.NoError(h.t, os.WriteFile(book.SourcePath, []byte("%PDF-1.7\nchanged version"), 0o600))
			_, err := h.service.Open(h.t.Context(), book.ID)
			return err
		}},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			book := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")).Book
			h.saveSegments(book.ID, 1, pdfSegment(1, "fixture"))
			require.NoError(t, h.store.SaveCover(t.Context(), book.ID, filepath.Join(h.root, "missing.png"), time.Now()))
			h.rejectWrite("test_write_failure", test.action, "books")
			assert.ErrorContains(t, test.call(h, book), "test_write_failure")
		})
	}
}

func TestOpenHandlesMissingCoverAndInvalidReplacement(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	book := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")).Book
	require.NoError(t, h.store.SaveCover(ctx, book.ID, filepath.Join(h.root, "missing.png"), time.Now()))
	reopened, err := h.service.Open(ctx, book.ID)
	require.NoError(t, err)
	assert.Equal(t, "pending", reopened.Book.CoverThumbnailStatus)
	assert.Empty(t, reopened.Book.CoverThumbnailPath)

	require.NoError(t, os.WriteFile(book.SourcePath, []byte("invalid PDF"), 0o600))
	_, err = h.service.Open(ctx, book.ID)
	assert.ErrorIs(t, err, books.ErrInvalidPDF)

	_, _, err = h.service.RefreshSource(ctx, library.Book{SourcePath: filepath.Join(h.root, "missing.pdf")})
	assert.ErrorIs(t, err, os.ErrNotExist)

	epub := newSampleEPUB(t)
	_, _, err = h.service.RefreshSource(ctx, library.Book{SourcePath: epub, Format: books.BookFormatPDF})
	assert.ErrorIs(t, err, books.ErrFormatMismatch)

	broken := newSampleEPUB(t, func(files map[string]string) { delete(files, "META-INF/container.xml") })
	info, err := os.Stat(broken)
	require.NoError(t, err)
	_, _, err = h.service.RefreshSource(ctx, library.Book{
		SourcePath: broken, Format: books.BookFormatEPUB, SizeBytes: info.Size(),
		SourceModTime: library.FormatSourceModTime(info.ModTime()),
	})
	assert.ErrorContains(t, err, "container.xml")
}

func TestLegacySourceAdoptionHandlesCopyAndDatabaseFailures(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	path := h.writePDF("Legacy.pdf", "%PDF-1.7\nfixture")
	book, err := h.store.Import(ctx, "legacy", path, "hash", books.BookFormatPDF, 10, time.Now())
	require.NoError(t, err)

	require.NoError(t, os.WriteFile(h.service.BooksDirectory(), nil, 0o600))
	entries, err := h.service.List(ctx)
	require.NoError(t, err)
	require.Len(t, entries, 1)
	assert.Equal(t, path, entries[0].SourcePath)
	assert.True(t, entries[0].Available)
	require.NoError(t, os.Remove(h.service.BooksDirectory()))

	h.rejectWrite("relink_failure", "UPDATE OF source_path", "books")
	_, err = h.service.List(ctx)
	assert.ErrorContains(t, err, "relink_failure")
	_, err = h.service.Open(ctx, book.ID)
	assert.ErrorContains(t, err, "relink_failure")
	assert.NoFileExists(t, filepath.Join(h.service.BookDirectory(book.ID), book.FileName))
}

func TestEPUBIndexBatchesAndUnavailableSections(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	path := newSampleEPUB(t, func(files map[string]string) {
		delete(files, "OEBPS/text/chapter2.xhtml")
		files["OEBPS/content.opf"] = strings.Replace(
			files["OEBPS/content.opf"],
			`<itemref idref="chap3"/>`,
			strings.Repeat(`<itemref idref="chap3"/>`, books.EpubIndexBatchSize),
			1,
		)
	})
	book := h.importBook(path)
	assert.Equal(t, books.EpubIndexBatchSize+2, book.IndexedSegments)
	assert.Equal(t, books.EpubIndexBatchSize+3, book.NextSegment)
	pkg, err := books.LoadEPUBPackage(path)
	require.NoError(t, err)
	require.NoError(t, h.service.IndexEPUBSpine(ctx, book.Book, &books.EpubPackage{}))

	missing := book.Book
	missing.SourcePath = filepath.Join(h.root, "missing.epub")
	assert.ErrorContains(t, h.service.IndexEPUBSpine(ctx, missing, pkg), "open EPUB archive")
	assert.ErrorContains(t, h.service.ExtractEPUBCover(ctx, book.Book, &books.EpubPackage{}), "no cover image")

	h.rejectWrite("index_failure", "INSERT", "book_segments")
	assert.ErrorContains(t, h.service.IndexEPUBSpine(ctx, book.Book, pkg), "index_failure")
	assert.ErrorContains(t, h.service.IndexEPUBSpine(ctx, book.Book, &books.EpubPackage{
		OPFDirectory: pkg.OPFDirectory, Spine: pkg.Spine[:1],
	}), "index_failure")
}

func TestEPUBIndexSavesASpineOfExactlyOneBatch(t *testing.T) {
	h := newHarness(t)
	path := newSampleEPUB(t, func(files map[string]string) {
		files["OEBPS/content.opf"] = strings.Replace(
			files["OEBPS/content.opf"],
			`<itemref idref="chap3"/>`,
			strings.Repeat(`<itemref idref="chap3"/>`, books.EpubIndexBatchSize-2),
			1,
		)
	})
	book := h.importBook(path)
	assert.Equal(t, books.EpubIndexBatchSize, book.IndexedSegments)
	assert.Equal(t, books.EpubIndexBatchSize+1, book.NextSegment)
}

func TestEPUBImportAndReplacementReportIndexingFailures(t *testing.T) {
	for _, mode := range []string{"import", "open", "relink"} {
		t.Run(mode, func(t *testing.T) {
			h := newHarness(t)
			ctx := t.Context()
			path := newSampleEPUB(t)
			replacement := newSampleEPUB(t, func(files map[string]string) {
				files["OEBPS/text/chapter1.xhtml"] = "<h1>A changed chapter</h1><p>new text</p>"
			})
			if mode == "import" {
				h.rejectWrite("index_failure", "INSERT", "book_segments")
				_, err := h.service.Import(ctx, path)
				assert.ErrorContains(t, err, "index_failure")
				return
			}
			original := h.importBook(path).Book
			h.rejectWrite("index_failure", "INSERT", "book_segments")
			var err error
			if mode == "relink" {
				_, err = h.service.Relink(ctx, original.ID, replacement)
			} else {
				data, readErr := os.ReadFile(replacement)
				require.NoError(t, readErr)
				require.NoError(t, os.WriteFile(original.SourcePath, data, 0o600))
				_, err = h.service.Open(ctx, original.ID)
			}
			assert.ErrorContains(t, err, "index_failure")
			assert.NoFileExists(t, original.CoverThumbnailPath)
		})
	}
}

func TestEPUBImportReloadError(t *testing.T) {
	h := newHarness(t)
	h.execSQL(`CREATE TRIGGER corrupt_indexed_book AFTER UPDATE OF page_count ON books
		BEGIN UPDATE books SET page_count = 'invalid' WHERE id = NEW.id; END`)
	_, err := h.service.Import(t.Context(), newSampleEPUB(t))
	assert.ErrorContains(t, err, "get book")
}

func TestBookServiceReportsIndexReadFailures(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	book := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")).Book
	h.saveSegments(book.ID, 1, pdfSegment(1, "fixture"))
	h.execSQL("ALTER TABLE book_segments RENAME TO old_segments")
	_, err := h.service.Open(ctx, book.ID)
	assert.ErrorContains(t, err, "count book segments")

	h.execSQL(`CREATE VIEW book_segments AS
		SELECT book_id, CASE WHEN ordinal > 0 THEN abs(-9223372036854775808) END AS ordinal FROM old_segments`)
	_, err = h.service.Open(ctx, book.ID)
	assert.ErrorContains(t, err, "find first missing segment")
	_, err = h.service.PendingIndexTargets(ctx)
	assert.ErrorContains(t, err, "find first missing segment")
}

func TestLibrarySearchHandlesStaleAndCorruptBookRecords(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	stale := h.importBook(h.writePDF("Stale.pdf", "%PDF-1.7\nstale")).Book
	h.saveSegments(stale.ID, 1, pdfSegment(1, "fixture"))
	h.execSQL("DELETE FROM books")

	hits, err := h.service.SearchLibrary(ctx, "fixture")
	require.NoError(t, err)
	assert.Empty(t, hits)

	book := h.importBook(h.writePDF("Corrupt.pdf", "%PDF-1.7\ncorrupt")).Book
	h.saveSegments(book.ID, 1, pdfSegment(1, "fixture"))
	h.execSQL("UPDATE books SET page_count = 'invalid'")
	_, err = h.service.SearchLibrary(ctx, "fixture")
	assert.ErrorContains(t, err, "get books")
}

func TestSaveSegmentsUsesSectionKindForEPUB(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	book := h.importBook(newSampleEPUB(t)).Book
	total, err := h.service.SaveSegments(ctx, book.ID, []library.BookSegment{{
		Ordinal: 1, Location: library.SpineLocation(0), Text: "revised chapter",
	}}, 3)
	require.NoError(t, err)
	assert.Equal(t, 3, total)
	hits, err := h.service.SearchBook(ctx, book.ID, "revised")
	require.NoError(t, err)
	require.Len(t, hits, 1)
	assert.Equal(t, library.SpineLocation(0), hits[0].Location)
}

func TestSaveSegmentsKeepsTheKindOfEachFormat(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	epub := h.importBook(newSampleEPUB(t)).Book
	pdf := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nguide")).Book
	h.saveSegments(epub.ID, 3, library.BookSegment{Ordinal: 1, Location: library.SpineLocation(0), Text: "section"})
	h.saveSegments(pdf.ID, 1, pdfSegment(1, "page"))

	for book, kind := range map[string]string{epub.ID: library.SegmentKindSection, pdf.ID: library.SegmentKindPage} {
		segments, err := h.store.ListBookSegments(ctx, book, 1, 1)
		require.NoError(t, err)
		require.Len(t, segments, 1)
		assert.Equal(t, kind, segments[0].Kind)
	}
}
