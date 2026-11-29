package app_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
)

func TestBookMethodsReportMissingRecords(t *testing.T) {
	h := newHarness(t)
	s := h.service
	removed, err := s.RemoveBook("missing")
	assert.False(t, removed)
	assert.EqualError(t, err, "The book is no longer in the library.")
	_, err = s.AddBookmark("missing", app.BookmarkInput{})
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.ListBookmarks("missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = s.ListHighlights("missing")
	assert.EqualError(t, err, "The book is no longer in the library.")
	assert.EqualError(t, s.RemoveHighlight("missing", 1), "The book is no longer in the library.")

	h.dialogs.path = h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")
	_, err = s.RelinkBook("missing")
	assert.EqualError(t, err, "The book is no longer in the library.")
	h.dialogs.path = ""
	file, err := s.RelinkBook("missing")
	assert.NoError(t, err)
	assert.Empty(t, file)
}

func TestBookHandlersTranslateInvalidLocationsAndIndexData(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	s := h.service
	location := app.BookmarkLocation{PDF: &app.PDFBookmarkLocation{Page: 1}}
	saved, err := s.AddBookmark(book.ID, app.BookmarkInput{Location: location, PageCount: 2})
	require.NoError(t, err)
	assert.Equal(t, location, saved.Location)
	assert.Equal(t, app.BookmarkLocation{}, app.ToBookmarkLocation(nil))
	assert.Equal(t, app.HighlightLocation{}, app.ToHighlightLocation(nil))

	assert.EqualError(t, s.RemoveBookmark(book.ID, app.BookmarkLocation{}), "The bookmark is invalid.")
	_, err = s.SaveBookSegments(book.ID, nil, 2)
	assert.EqualError(t, err, "The book index data is invalid.")
	assert.ErrorContains(t, s.SaveBookCover(book.ID, "data:image/png;base64,"+strings.Repeat("A", 4*books.MaxCoverBytes/3+4)), "too large")

	s.ClearContext()
	require.NoError(t, s.MarkBookCoverFailed(book.ID))
	listed, err := s.ListBooks()
	require.NoError(t, err)
	require.Len(t, listed, 1)
	assert.Equal(t, "failed", listed[0].CoverStatus)
}

func TestOpenAndRelinkTranslateFormatMismatch(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	pdf := h.importPDF("Guide.pdf")
	h.dialogs.path = writeTestEPUB(t, h.root)
	_, err := h.service.RelinkBook(pdf.ID)
	assert.EqualError(t, err, "The file format does not match this library entry.")

	id := "legacy"
	path := filepath.Join(h.root, "data", "books", id, "Wrong.epub")
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o700))
	body, err := os.ReadFile(h.dialogs.path)
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(path, body, 0o600))
	_, err = h.store.Import(ctx, id, path, "legacy-hash", library.BookFormatPDF, int64(len(body)), time.Now())
	require.NoError(t, err)
	_, err = h.service.OpenBook(id)
	assert.EqualError(t, err, "The file format does not match this library entry.")

	h.useJapanese()
	_, err = h.service.OpenBook(id)
	assert.EqualError(t, err, "ファイルの形式が本棚の記録と一致しません。")
}

func TestRemoveBookTranslatesMissingBook(t *testing.T) {
	h := newHarness(t)
	h.useJapanese()
	removed, err := h.service.RemoveBook("missing")
	assert.False(t, removed)
	assert.EqualError(t, err, "この本は本棚にありません。")
}

func TestRemoveBookTranslatesBookRemovedDuringConfirmation(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	h.dialogs.confirmed = true
	h.dialogs.beforeConfirm = func() { require.NoError(t, h.store.Remove(t.Context(), book.ID)) }
	removed, err := h.service.RemoveBook(book.ID)
	assert.False(t, removed)
	assert.EqualError(t, err, "The book is no longer in the library.")
}

func TestBooksHandlersPropagateStorageErrors(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	h.dialogs.confirmed = true
	h.dialogs.beforeConfirm = func() { require.NoError(t, h.store.Close()) }
	removed, err := h.service.RemoveBook(book.ID)
	assert.False(t, removed)
	assert.ErrorContains(t, err, "database is closed")

	_, err = h.service.ListBooks()
	assert.ErrorContains(t, err, "database is closed")
	_, err = h.service.PendingIndexBooks()
	assert.ErrorContains(t, err, "database is closed")
}

func TestCoverContentTypes(t *testing.T) {
	for name, want := range map[string]string{
		"cover.JPEG": "image/jpeg",
		"cover.webp": "image/webp",
		"cover.gif":  "image/gif",
		"cover.svg":  "image/svg+xml",
		"cover.png":  "image/png",
	} {
		assert.Equal(t, want, app.CoverContentType(name))
	}
}

func TestRenameReturnsUpdatedBookSummary(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	renamed, err := h.service.RenameBook(book.ID, "Renamed")
	require.NoError(t, err)
	assert.Equal(t, book.ID, renamed.ID)
	assert.Equal(t, "Renamed", renamed.Title)
	assert.Equal(t, "Guide.pdf", renamed.FileName)
}

func TestBookErrorsTranslateDRMProtection(t *testing.T) {
	h := newHarness(t)
	assert.EqualError(t, h.service.BookError(books.ErrEPUBDRMProtected), "This EPUB is DRM-protected and cannot be opened.")
	h.useJapanese()
	assert.EqualError(t, h.service.BookError(books.ErrEPUBDRMProtected), "このEPUBはDRM保護されているため開けません。")
}
