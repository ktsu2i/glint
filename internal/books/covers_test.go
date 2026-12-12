package books_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
)

func TestSaveCoverReportsFileErrors(t *testing.T) {
	h := newHarness(t)
	book := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")).Book
	ctx := t.Context()
	dir := filepath.Join(h.dataDir, "covers")
	target := filepath.Join(dir, book.ID+"-"+book.FileHash[:12]+".png")

	require.NoError(t, os.WriteFile(dir, nil, 0o600))
	assert.ErrorContains(t, h.service.SaveCover(ctx, book.ID, pngCover), "create cover directory")
	require.NoError(t, os.Remove(dir))
	require.NoError(t, os.MkdirAll(target+".tmp", 0o700))
	assert.ErrorContains(t, h.service.SaveCover(ctx, book.ID, pngCover), "write cover image")
	require.NoError(t, os.Remove(target+".tmp"))
	require.NoError(t, os.Mkdir(target, 0o700))
	assert.ErrorContains(t, h.service.SaveCover(ctx, book.ID, pngCover), "store cover image")
	assert.NoFileExists(t, target+".tmp")

	require.NoError(t, h.service.MarkCoverFailed(ctx, book.ID))
	saved, err := h.store.Get(ctx, book.ID)
	require.NoError(t, err)
	assert.Equal(t, "failed", saved.CoverThumbnailStatus)
}

func TestEPUBCoverReportsInvalidEntries(t *testing.T) {
	for _, test := range []struct {
		name    string
		content string
		remove  bool
		want    string
	}{
		{"missing entry", "", true, "not found"},
		{"empty entry", "", false, "image is empty"},
		{"oversized entry", strings.Repeat("x", books.MaxEPUBCoverBytes+1), false, "image is too large"},
	} {
		t.Run(test.name, func(t *testing.T) {
			h := newHarness(t)
			path := newSampleEPUB(t, func(files map[string]string) {
				const name = "OEBPS/images/cover.png"
				if test.remove {
					delete(files, name)
				} else {
					files[name] = test.content
				}
			})
			book := h.importBook(path).Book
			assert.Equal(t, "failed", book.CoverThumbnailStatus)
			pkg, err := books.LoadEPUBPackage(path)
			require.NoError(t, err)
			assert.ErrorContains(t, h.service.ExtractEPUBCover(t.Context(), book, pkg), test.want)
		})
	}
}

func TestEPUBCoverAcceptsTheLargestImageAndNamesItByHash(t *testing.T) {
	h := newHarness(t)
	path := newSampleEPUB(t, func(files map[string]string) {
		files["OEBPS/images/cover.png"] = strings.Repeat("x", books.MaxEPUBCoverBytes)
	})
	book := h.importBook(path).Book
	assert.Equal(t, "ready", book.CoverThumbnailStatus)
	assert.Equal(t, book.ID+"-"+book.FileHash[:12]+".png", filepath.Base(book.CoverThumbnailPath))
}

func TestEPUBCoverReportsFileErrors(t *testing.T) {
	h := newHarness(t)
	path := newSampleEPUB(t)
	book := h.importBook(path).Book
	pkg, err := books.LoadEPUBPackage(path)
	require.NoError(t, err)
	ctx := t.Context()
	target := book.CoverThumbnailPath
	dir := filepath.Dir(target)

	require.NoError(t, os.Remove(target))
	require.NoError(t, os.Remove(dir))
	require.NoError(t, os.WriteFile(dir, nil, 0o600))
	assert.ErrorContains(t, h.service.ExtractEPUBCover(ctx, book, pkg), "create cover directory")
	require.NoError(t, os.Remove(dir))
	require.NoError(t, os.MkdirAll(target+".tmp", 0o700))
	assert.ErrorContains(t, h.service.ExtractEPUBCover(ctx, book, pkg), "write EPUB cover")
	require.NoError(t, os.Remove(target+".tmp"))
	require.NoError(t, os.Mkdir(target, 0o700))
	assert.ErrorContains(t, h.service.ExtractEPUBCover(ctx, book, pkg), "store EPUB cover")
	assert.NoFileExists(t, target+".tmp")

	require.NoError(t, os.Remove(book.SourcePath))
	assert.ErrorContains(t, h.service.ExtractEPUBCover(ctx, book, pkg), "open EPUB archive")
}
