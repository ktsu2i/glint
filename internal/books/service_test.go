package books_test

import (
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

var pngCover = append([]byte("\x89PNG\r\n\x1a\n"), []byte("cover")...)

type harness struct {
	t       *testing.T
	root    string
	dataDir string
	store   *library.Store
	service *books.Service
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	require.NoError(t, os.MkdirAll(dataDir, 0o700))
	store := library.New(filepath.Join(dataDir, "library.sqlite3"))
	require.NoError(t, store.Connect())
	t.Cleanup(func() { _ = store.Close() })
	return &harness{t: t, root: root, dataDir: dataDir, store: store, service: books.New(store, dataDir)}
}

func pdfSegment(pageNumber int, text string) library.BookSegment {
	return library.BookSegment{Ordinal: pageNumber, Location: "page:" + strconv.Itoa(pageNumber), Text: text}
}

func (h *harness) writePDF(name, body string) string {
	path := filepath.Join(h.root, name)
	require.NoError(h.t, os.WriteFile(path, []byte(body), 0o600))
	return path
}

func (h *harness) importBook(path string) books.OpenedBook {
	h.t.Helper()
	opened, err := h.service.Import(h.t.Context(), path)
	require.NoError(h.t, err)
	return opened
}

func (h *harness) saveSegments(bookID string, total int, segments ...library.BookSegment) {
	h.t.Helper()
	_, err := h.service.SaveSegments(h.t.Context(), bookID, segments, total)
	require.NoError(h.t, err)
}

func TestImportPDFRecordsBook(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("sample.pdf", "%PDF-1.7\nfixture")

	opened := h.importBook(path)
	assert.Equal(t, "sample.pdf", opened.Book.FileName)
	assert.Equal(t, "sample", opened.Book.Display())
	assert.Equal(t, books.BookFormatPDF, opened.Book.Format)
	assert.Equal(t, filepath.Join(h.dataDir, "books", opened.Book.ID, "sample.pdf"), opened.Book.SourcePath)
	assert.FileExists(t, opened.Book.SourcePath)
}

func TestImportMarksTheBookOpenedButAddLeavesItUnread(t *testing.T) {
	h := newHarness(t)
	imported := h.importBook(h.writePDF("Imported.pdf", "%PDF-1.7\nimported"))
	added, err := h.service.Add(t.Context(), h.writePDF("Added.pdf", "%PDF-1.7\nadded"))
	require.NoError(t, err)
	assert.Equal(t, "Added.pdf", added.Book.FileName)
	assert.FileExists(t, added.Book.SourcePath)
	assert.Equal(t, 1, added.NextSegment)

	importedBook, err := h.service.Get(t.Context(), imported.Book.ID)
	require.NoError(t, err)
	assert.NotEmpty(t, importedBook.LastOpenedAt)
	addedBook, err := h.service.Get(t.Context(), added.Book.ID)
	require.NoError(t, err)
	assert.Empty(t, addedBook.LastOpenedAt)

	_, err = h.service.Add(t.Context(), h.writePDF("Imported again.pdf", "%PDF-1.7\nimported"))
	require.NoError(t, err)
	again, err := h.service.Get(t.Context(), imported.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, importedBook.LastOpenedAt, again.LastOpenedAt, "adding a book again keeps when it was last opened")

	_, err = h.service.Add(t.Context(), h.writePDF("notes.txt", "plain"))
	assert.ErrorIs(t, err, books.ErrUnsupportedBookFormat)
}

func TestImportedBookSurvivesDeletingTheOriginalFile(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("Deleted.pdf", "%PDF-1.7\nfixture")
	opened := h.importBook(path)
	require.NoError(t, os.Remove(path))

	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	require.Len(t, entries, 1)
	assert.True(t, entries[0].Available)
	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, opened.Book.SourcePath, reopened.Book.SourcePath)
}

func TestImportingTheSameFileAgainKeepsOneEntryAndCopy(t *testing.T) {
	h := newHarness(t)
	first := h.importBook(h.writePDF("Twice.pdf", "%PDF-1.7\nfixture"))
	second := h.importBook(h.writePDF("Renamed Twice.pdf", "%PDF-1.7\nfixture"))

	assert.Equal(t, first.Book.ID, second.Book.ID)
	assert.Equal(t, filepath.Join(h.dataDir, "books", first.Book.ID, "Renamed Twice.pdf"), second.Book.SourcePath)
	files, err := os.ReadDir(filepath.Join(h.dataDir, "books", first.Book.ID))
	require.NoError(t, err)
	assert.Len(t, files, 1)
	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	assert.Len(t, entries, 1)
}

func TestListMovesBooksAddedBeforeCopyingIntoTheLibrary(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("Legacy.pdf", "%PDF-1.7\nlegacy")
	inspection, _, err := books.InspectBook(path)
	require.NoError(t, err)
	legacy, err := h.store.Import(t.Context(), "legacy", path, inspection.FileHash, books.BookFormatPDF, inspection.SizeBytes, time.Now())
	require.NoError(t, err)
	require.NoError(t, h.store.SaveReadingPosition(t.Context(), legacy.ID, 4, 9, "", time.Now()))

	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	require.Len(t, entries, 1)
	stored := filepath.Join(h.dataDir, "books", "legacy", "Legacy.pdf")
	assert.Equal(t, stored, entries[0].SourcePath)
	assert.Equal(t, 4, entries[0].LastPage)

	require.NoError(t, os.Remove(path))
	reopened, err := h.service.Open(t.Context(), legacy.ID)
	require.NoError(t, err)
	assert.Equal(t, stored, reopened.Book.SourcePath)
	assert.Equal(t, 4, reopened.Book.LastPage)
}

func TestImportPDFRejectsInvalidHeader(t *testing.T) {
	h := newHarness(t)
	_, err := h.service.Import(t.Context(), h.writePDF("invalid.pdf", "not a pdf"))
	assert.ErrorIs(t, err, books.ErrInvalidPDF)
}

func TestImportRejectsUnsupportedFormat(t *testing.T) {
	h := newHarness(t)
	_, err := h.service.Import(t.Context(), h.writePDF("notes.txt", "plain text"))
	assert.ErrorIs(t, err, books.ErrUnsupportedBookFormat)
}

func TestLibraryPersistsBooksCoverAndReadingPosition(t *testing.T) {
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	require.NoError(t, os.MkdirAll(dataDir, 0o700))
	path := filepath.Join(root, "Persistent Guide.pdf")
	require.NoError(t, os.WriteFile(path, []byte("%PDF-1.7\nfixture"), 0o600))

	store := library.New(filepath.Join(dataDir, "library.sqlite3"))
	require.NoError(t, store.Connect())
	service := books.New(store, dataDir)

	opened, err := service.Import(t.Context(), path)
	require.NoError(t, err)
	assert.NotEmpty(t, opened.Book.ID)
	assert.Equal(t, "Persistent Guide", opened.Book.Display())
	require.NoError(t, service.SaveReadingPosition(t.Context(), opened.Book.ID, 3, 8, ""))
	require.NoError(t, service.SaveCover(t.Context(), opened.Book.ID, pngCover))
	require.NoError(t, store.Close())

	store = library.New(filepath.Join(dataDir, "library.sqlite3"))
	require.NoError(t, store.Connect())
	t.Cleanup(func() { _ = store.Close() })
	service = books.New(store, dataDir)

	entries, err := service.List(t.Context())
	require.NoError(t, err)
	require.Len(t, entries, 1)
	entry := entries[0]
	assert.Equal(t, 3, entry.LastPage)
	assert.Equal(t, 8, entry.PageCount)
	assert.Equal(t, "ready", entry.CoverThumbnailStatus)
	assert.FileExists(t, entry.CoverThumbnailPath)
	assert.True(t, entry.Available)
	reopened, err := service.Open(t.Context(), entry.ID)
	require.NoError(t, err)
	assert.Equal(t, 3, reopened.Book.LastPage)
}

func TestServiceKeepsBindingDirection(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Manga.pdf", "%PDF-1.7\nfixture"))

	require.NoError(t, h.service.SaveBindingDirection(t.Context(), opened.Book.ID, library.BindingRightToLeft))
	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, library.BindingRightToLeft, reopened.Book.BindingDirection)
	assert.ErrorIs(t, h.service.SaveBindingDirection(t.Context(), opened.Book.ID, "up"), library.ErrInvalidBindingDirection)
}

func TestServiceKeepsPageLayout(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Slides.pdf", "%PDF-1.7\nfixture"))
	assert.Empty(t, opened.Book.PageLayout)

	require.NoError(t, h.service.SavePageLayout(t.Context(), opened.Book.ID, library.PageLayoutSpread))
	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, library.PageLayoutSpread, reopened.Book.PageLayout)
	assert.ErrorIs(t, h.service.SavePageLayout(t.Context(), opened.Book.ID, "scroll"), library.ErrInvalidPageLayout)
}

func TestOpenReportsMissingSource(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Moved.pdf", "%PDF-1.7\nfixture"))
	require.NoError(t, os.Remove(opened.Book.SourcePath))

	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	require.Len(t, entries, 1)
	assert.False(t, entries[0].Available)
	_, err = h.service.Open(t.Context(), opened.Book.ID)
	assert.ErrorIs(t, err, books.ErrSourceMissing)
}

func TestRemoveDeletesRecordCoverAndCopyButKeepsSourcePDF(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("Removable.pdf", "%PDF-1.7\nfixture")
	opened := h.importBook(path)
	require.NoError(t, h.service.SaveCover(t.Context(), opened.Book.ID, pngCover))
	covers, err := filepath.Glob(filepath.Join(h.dataDir, "covers", "*.png"))
	require.NoError(t, err)
	require.Len(t, covers, 1)

	require.NoError(t, h.service.Remove(t.Context(), opened.Book.ID))

	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	assert.Empty(t, entries)
	assert.NoFileExists(t, covers[0])
	assert.FileExists(t, path, "Remove must not delete the user's source PDF")
	assert.NoDirExists(t, filepath.Join(h.dataDir, "books", opened.Book.ID), "Remove deletes the library copy")
	assert.ErrorIs(t, h.service.Remove(t.Context(), opened.Book.ID), library.ErrBookNotFound)
}

func TestRenameUpdatesDisplayedTitleWithoutTouchingFileName(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Original Title.pdf", "%PDF-1.7\nfixture"))
	assert.Equal(t, "Original Title", opened.Book.Display())

	entry, err := h.service.Rename(t.Context(), opened.Book.ID, "  My Custom Name  ")
	require.NoError(t, err)
	assert.Equal(t, "My Custom Name", entry.Display())
	assert.Equal(t, "Original Title.pdf", entry.FileName, "file name must keep tracking the PDF on disk")

	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, "My Custom Name", reopened.Book.Display())

	_, err = h.service.Rename(t.Context(), opened.Book.ID, "   ")
	assert.ErrorIs(t, err, library.ErrInvalidDisplayName)
	_, err = h.service.Rename(t.Context(), "missing", "anything")
	assert.Error(t, err)
}

func TestSaveCoverRejectsInvalidContent(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Cover.pdf", "%PDF-1.7\nfixture"))
	assert.ErrorIs(t, h.service.SaveCover(t.Context(), opened.Book.ID, []byte("not a png")), books.ErrInvalidCover)
	assert.ErrorIs(t, h.service.SaveCover(t.Context(), opened.Book.ID, make([]byte, books.MaxCoverBytes+1)), books.ErrInvalidCover)
	largest := append(append([]byte(nil), pngCover[:8]...), make([]byte, books.MaxCoverBytes-8)...)
	require.NoError(t, h.service.SaveCover(t.Context(), opened.Book.ID, largest), "a cover of exactly the size limit is saved")
	require.NoError(t, h.service.SaveCover(t.Context(), opened.Book.ID, pngCover[:8]), "the PNG signature alone is enough")
	assert.Error(t, h.service.SaveCover(t.Context(), "missing", pngCover))
}

func TestLibraryResetsCoverWhenCacheOrPDFChanges(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Changing.pdf", "%PDF-1.7\nfirst"))
	require.NoError(t, h.service.SaveCover(t.Context(), opened.Book.ID, pngCover))
	covers, err := filepath.Glob(filepath.Join(h.dataDir, "covers", "*.png"))
	require.NoError(t, err)
	require.Len(t, covers, 1)
	require.NoError(t, os.Remove(covers[0]))
	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	require.Len(t, entries, 1)
	assert.Equal(t, "pending", entries[0].CoverThumbnailStatus)

	require.NoError(t, os.WriteFile(opened.Book.SourcePath, []byte("%PDF-1.7\nsecond version"), 0o600))
	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, "pending", reopened.Book.CoverThumbnailStatus)
	assert.Greater(t, reopened.Book.SizeBytes, opened.Book.SizeBytes)
}

func TestIndexesAndSearchesBookPages(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Searchable.pdf", "%PDF-1.7\nfixture"))
	assert.Zero(t, opened.IndexedSegments)

	count, err := h.service.SaveSegments(t.Context(), opened.Book.ID, []library.BookSegment{
		pdfSegment(1, "Evidence from the first page."),
		pdfSegment(2, "A retrieval pipeline returns evidence."),
	}, 2)
	require.NoError(t, err)
	assert.Equal(t, 2, count)

	results, err := h.service.SearchBook(t.Context(), opened.Book.ID, "retrieval evidence")
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 2, results[0].Ordinal)
	assert.Equal(t, "page:2", results[0].Location)

	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, 2, reopened.IndexedSegments)
	_, err = h.service.SearchBook(t.Context(), opened.Book.ID, "   ")
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
}

func TestSearchesLibraryAcrossBooks(t *testing.T) {
	h := newHarness(t)
	guide := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nguide"))
	cookbook := h.importBook(h.writePDF("Cookbook.pdf", "%PDF-1.7\ncookbook"))
	notes := h.importBook(h.writePDF("Notes.pdf", "%PDF-1.7\nnotes"))

	h.saveSegments(guide.Book.ID, 2,
		pdfSegment(1, "Context builder filters what gets sent."),
		pdfSegment(2, "Mention of context builder once more."),
	)
	h.saveSegments(cookbook.Book.ID, 1, pdfSegment(1, "Context builder. Context builder. Context builder."))
	h.saveSegments(notes.Book.ID, 1, pdfSegment(1, "Unrelated lexical evidence about retrieval."))

	hits, err := h.service.SearchLibrary(t.Context(), "context builder")
	require.NoError(t, err)
	require.Len(t, hits, 2, "only matching books should be returned")
	assert.Equal(t, cookbook.Book.ID, hits[0].Entry.ID)
	assert.True(t, hits[0].Entry.Available)
	assert.GreaterOrEqual(t, hits[0].TotalMatches, 3)
	assert.NotEmpty(t, hits[0].Segments)
	assert.Equal(t, guide.Book.ID, hits[1].Entry.ID)
	assert.Len(t, hits[1].Segments, 2)

	_, err = h.service.SearchLibrary(t.Context(), "   ")
	assert.ErrorIs(t, err, library.ErrInvalidBookSearchQuery)
	empty, err := h.service.SearchLibrary(t.Context(), "nonexistent_term")
	require.NoError(t, err)
	assert.Empty(t, empty)
}

func TestImportsEPUBAndIndexesSpine(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(newSampleEPUB(t))
	assert.Equal(t, books.BookFormatEPUB, opened.Book.Format)
	assert.Len(t, opened.Spine, 3)
	assert.Equal(t, 3, opened.IndexedSegments)

	results, err := h.service.SearchBook(t.Context(), opened.Book.ID, "retrieval pipeline")
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 2, results[0].Ordinal)
	assert.Equal(t, "spine:1", results[0].Location)

	entries, err := h.service.List(t.Context())
	require.NoError(t, err)
	require.Len(t, entries, 1)
	assert.Equal(t, books.BookFormatEPUB, entries[0].Format)
	assert.Equal(t, "ready", entries[0].CoverThumbnailStatus)

	covers, err := filepath.Glob(filepath.Join(h.dataDir, "covers", opened.Book.ID+"-*.png"))
	require.NoError(t, err)
	require.Len(t, covers, 1)
}

func TestImportRejectsDRMProtectedEPUB(t *testing.T) {
	h := newHarness(t)
	path := newSampleEPUB(t, func(files map[string]string) {
		files["META-INF/encryption.xml"] = "<encryption xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\"></encryption>"
	})

	_, err := h.service.Import(t.Context(), path)
	assert.ErrorIs(t, err, books.ErrEPUBDRMProtected)
}

func TestPersistsPageBookmarks(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Bookmarks.pdf", "%PDF-1.7\nfixture"))
	id := opened.Book.ID

	page5 := library.PDFBookmarkLocation{Page: 5}
	saved, err := h.service.AddBookmark(t.Context(), id, library.NewBookmark{Location: page5, PageCount: 12})
	require.NoError(t, err)
	assert.Equal(t, page5, saved.Location)
	assert.NotEmpty(t, saved.CreatedAt)
	_, err = h.service.AddBookmark(t.Context(), id, library.NewBookmark{
		Location: library.PDFBookmarkLocation{Page: 13}, PageCount: 12,
	})
	assert.ErrorIs(t, err, library.ErrInvalidBookmark)

	bookmarks, err := h.service.ListBookmarks(t.Context(), id)
	require.NoError(t, err)
	require.Len(t, bookmarks, 1)
	assert.Equal(t, page5, bookmarks[0].Location)
	require.NoError(t, h.service.RemoveBookmark(t.Context(), id, page5))
	bookmarks, err = h.service.ListBookmarks(t.Context(), id)
	require.NoError(t, err)
	assert.Empty(t, bookmarks)
}

func TestOpenSkipsHashingWhenSizeAndModTimeAreUnchanged(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Stable.pdf", "%PDF-1.7\nfirst"))
	path := opened.Book.SourcePath
	h.saveSegments(opened.Book.ID, 1, pdfSegment(1, "indexed"))
	info, err := os.Stat(path)
	require.NoError(t, err)

	require.NoError(t, os.WriteFile(path, []byte("%PDF-1.7\nfirsT"), 0o600))
	require.NoError(t, os.Chtimes(path, info.ModTime(), info.ModTime()))
	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, 1, reopened.IndexedSegments, "same size and mtime must be trusted without rehashing")

	require.NoError(t, os.Chtimes(path, info.ModTime(), info.ModTime().Add(time.Second)))
	reopened, err = h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Zero(t, reopened.IndexedSegments, "a newer mtime triggers a rehash that detects the new content")
}

func TestOpenRecordsModTimeWhenOnlyModTimeChanges(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Touched.pdf", "%PDF-1.7\nfixture"))
	path := opened.Book.SourcePath
	h.saveSegments(opened.Book.ID, 1, pdfSegment(1, "indexed"))

	touched := time.Now().Add(time.Hour)
	require.NoError(t, os.Chtimes(path, touched, touched))
	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, 1, reopened.IndexedSegments, "same content keeps the index")

	stored, err := h.store.Get(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, library.FormatSourceModTime(touched), stored.SourceModTime)
}

func TestPersistsHighlights(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Highlights.pdf", "%PDF-1.7\nfixture"))
	id := opened.Book.ID
	input := library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  4,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.4, Width: 0.6, Height: 0.03}},
		},
		PageCount: 12,
		Color:     "purple",
		Text:      "interfaces belong to the consumer",
	}

	saved, err := h.service.AddHighlight(t.Context(), id, input)
	require.NoError(t, err)
	assert.Positive(t, saved.ID)
	assert.NotEmpty(t, saved.CreatedAt)
	input.Color = "red"
	_, err = h.service.AddHighlight(t.Context(), id, input)
	assert.ErrorIs(t, err, library.ErrInvalidHighlight)

	highlights, err := h.service.ListHighlights(t.Context(), id)
	require.NoError(t, err)
	assert.Equal(t, []library.BookHighlight{saved}, highlights)
	changed, err := h.service.ChangeHighlightColor(t.Context(), id, saved.ID, "yellow")
	require.NoError(t, err)
	assert.Equal(t, "yellow", changed.Color)
	noted, err := h.service.ChangeHighlightNote(t.Context(), id, saved.ID, "revisit this")
	require.NoError(t, err)
	assert.Equal(t, "revisit this", noted.Note)
	require.NoError(t, h.service.RemoveHighlight(t.Context(), id, saved.ID))
	highlights, err = h.service.ListHighlights(t.Context(), id)
	require.NoError(t, err)
	assert.Empty(t, highlights)
}

func TestOpenKeepsBookmarksWhenContentChanges(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("Revised.pdf", "%PDF-1.7\nfirst edition")
	opened := h.importBook(path)
	_, err := h.service.AddBookmark(t.Context(), opened.Book.ID, library.NewBookmark{
		Location: library.PDFBookmarkLocation{Page: 3}, PageCount: 10,
	})
	require.NoError(t, err)

	require.NoError(t, os.WriteFile(path, []byte("%PDF-1.7\nsecond edition, revised"), 0o600))
	_, err = h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)

	bookmarks, err := h.service.ListBookmarks(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 1)
	assert.Equal(t, library.PDFBookmarkLocation{Page: 3}, bookmarks[0].Location)
}

func TestOpenLoadsEPUBSpineWithoutRehashing(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(newSampleEPUB(t))

	reopened, err := h.service.Open(t.Context(), opened.Book.ID)
	require.NoError(t, err)
	assert.Len(t, reopened.Spine, 3)
	assert.Equal(t, 3, reopened.IndexedSegments)
}

func TestRelinkRejectsFormatMismatch(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(h.writePDF("Relink.pdf", "%PDF-1.7\nfixture"))

	_, err := h.service.Relink(t.Context(), opened.Book.ID, newSampleEPUB(t))
	assert.ErrorIs(t, err, books.ErrFormatMismatch)

	moved := h.writePDF("Moved Relink.pdf", "%PDF-1.7\nfixture")
	relinked, err := h.service.Relink(t.Context(), opened.Book.ID, moved)
	require.NoError(t, err)
	assert.Equal(t, filepath.Join(h.dataDir, "books", opened.Book.ID, "Moved Relink.pdf"), relinked.Book.SourcePath)
	assert.FileExists(t, relinked.Book.SourcePath)
	assert.NoFileExists(t, opened.Book.SourcePath, "the copy of the previous file is replaced")
}

func TestPendingIndexTargetsListsAvailablePDFsWithMissingPages(t *testing.T) {
	h := newHarness(t)
	partial := h.importBook(h.writePDF("Partial.pdf", "%PDF-1.7\npartial"))
	h.saveSegments(partial.Book.ID, 5, pdfSegment(1, "one"), pdfSegment(2, "two"))

	complete := h.importBook(h.writePDF("Complete.pdf", "%PDF-1.7\ncomplete"))
	h.saveSegments(complete.Book.ID, 1, pdfSegment(1, "one"))

	missing := h.importBook(h.writePDF("Missing.pdf", "%PDF-1.7\nmissing"))
	h.saveSegments(missing.Book.ID, 3, pdfSegment(1, "one"))
	require.NoError(t, os.Remove(missing.Book.SourcePath))

	h.importBook(h.writePDF("Unopened.pdf", "%PDF-1.7\nunopened"))
	h.importBook(newSampleEPUB(t))

	targets, err := h.service.PendingIndexTargets(t.Context())
	require.NoError(t, err)
	require.Len(t, targets, 1)
	assert.Equal(t, partial.Book.ID, targets[0].Book.ID)
	assert.Equal(t, 3, targets[0].NextSegment)
	assert.Equal(t, 5, targets[0].Total)

	reopened, err := h.service.Open(t.Context(), partial.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, 3, reopened.NextSegment)
}

func TestPendingIndexTargetsIncludeABookMissingOnlyItsLastPage(t *testing.T) {
	h := newHarness(t)
	book := h.importBook(h.writePDF("Almost.pdf", "%PDF-1.7\nalmost"))
	h.saveSegments(book.Book.ID, 3, pdfSegment(1, "one"), pdfSegment(2, "two"))

	targets, err := h.service.PendingIndexTargets(t.Context())
	require.NoError(t, err)
	require.Len(t, targets, 1)
	assert.Equal(t, 3, targets[0].NextSegment)
}

func TestStoresEPUBSectionHeadings(t *testing.T) {
	h := newHarness(t)
	opened := h.importBook(newSampleEPUB(t))
	assert.Equal(t, 4, opened.NextSegment)

	results, err := h.service.SearchBook(t.Context(), opened.Book.ID, "retrieval pipeline")
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, "Chapter Two", results[0].HeadingPath)
}

func TestAddHighlightPlacesItByTheBookFormat(t *testing.T) {
	h := newHarness(t)
	pdf := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nfixture"))
	epub := h.importBook(newSampleEPUB(t))
	rects := []library.HighlightRect{{X: 0.1, Y: 0.2, Width: 0.3, Height: 0.02}}
	const cfi = "epubcfi(/6/4!/4/2,/1:0,/1:5)"

	onPage := library.PDFHighlightLocation{Page: 1, Rects: rects}
	inSection := library.EPUBHighlightLocation{Section: 2, CFI: cfi}

	_, err := h.service.AddHighlight(t.Context(), pdf.Book.ID, library.NewHighlight{
		Location: onPage, PageCount: 3, Color: "yellow", Text: "page text",
	})
	require.NoError(t, err)
	_, err = h.service.AddHighlight(t.Context(), pdf.Book.ID, library.NewHighlight{
		Location: inSection, PageCount: 3, Color: "yellow", Text: "page text",
	})
	require.ErrorIs(t, err, library.ErrInvalidHighlight, "a PDF highlight is placed on a page")

	saved, err := h.service.AddHighlight(t.Context(), epub.Book.ID, library.NewHighlight{
		Location: inSection, PageCount: 3, Color: "green", Text: "section text",
	})
	require.NoError(t, err)
	assert.Equal(t, inSection, saved.Location)
	_, err = h.service.AddHighlight(t.Context(), epub.Book.ID, library.NewHighlight{
		Location: onPage, PageCount: 3, Color: "green", Text: "section text",
	})
	require.ErrorIs(t, err, library.ErrInvalidHighlight, "an EPUB highlight is placed by a CFI")

	listed, err := h.service.ListHighlights(t.Context(), epub.Book.ID)
	require.NoError(t, err)
	assert.Equal(t, []library.BookHighlight{saved}, listed)
}

func TestAddBookmarkPlacesItByTheBookFormat(t *testing.T) {
	h := newHarness(t)
	pdf := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nfixture"))
	epub := h.importBook(newSampleEPUB(t))
	const first = "epubcfi(/6/4!/4/2/1:0)"
	const second = "epubcfi(/6/4!/4/8/1:12)"

	firstPlace := library.EPUBBookmarkLocation{Section: 2, CFI: first, Progress: 0.25}
	secondPlace := library.EPUBBookmarkLocation{Section: 2, CFI: second, Progress: 0.3}

	_, err := h.service.AddBookmark(t.Context(), pdf.Book.ID, library.NewBookmark{Location: firstPlace, PageCount: 3})
	require.ErrorIs(t, err, library.ErrInvalidBookmark, "a PDF bookmark marks a page, not a CFI")
	_, err = h.service.AddBookmark(t.Context(), epub.Book.ID, library.NewBookmark{
		Location: library.PDFBookmarkLocation{Page: 2}, PageCount: 3,
	})
	require.ErrorIs(t, err, library.ErrInvalidBookmark, "an EPUB bookmark needs a CFI")

	saved, err := h.service.AddBookmark(t.Context(), epub.Book.ID, library.NewBookmark{Location: firstPlace, PageCount: 3})
	require.NoError(t, err)
	assert.Equal(t, firstPlace, saved.Location)
	_, err = h.service.AddBookmark(t.Context(), epub.Book.ID, library.NewBookmark{Location: secondPlace, PageCount: 3})
	require.NoError(t, err)

	bookmarks, err := h.service.ListBookmarks(t.Context(), epub.Book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 2, "a section can hold several bookmarks")
	require.NoError(t, h.service.RemoveBookmark(t.Context(), epub.Book.ID, firstPlace))
	bookmarks, err = h.service.ListBookmarks(t.Context(), epub.Book.ID)
	require.NoError(t, err)
	require.Len(t, bookmarks, 1)
	assert.Equal(t, secondPlace, bookmarks[0].Location)
}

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
