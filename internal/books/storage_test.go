package books_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
)

func TestBookCopyReportsFailuresAndCleansUp(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")
	assert.False(t, h.service.IsStored("relative.pdf"))
	_, err := h.service.StoreCopy("", path)
	assert.ErrorContains(t, err, "empty book id")

	require.NoError(t, os.WriteFile(h.service.BooksDirectory(), nil, 0o600))
	_, err = h.service.StoreCopy("book", path)
	assert.ErrorContains(t, err, "create book directory")
	require.NoError(t, os.Remove(h.service.BooksDirectory()))

	_, err = h.service.StoreCopy("book", filepath.Join(h.root, "missing.pdf"))
	assert.ErrorIs(t, err, os.ErrNotExist)

	assert.ErrorIs(t, books.CopyBookFile(inspectionFile{err: os.ErrClosed}, h.root, path), os.ErrClosed)
	file, err := os.Open(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = file.Close() })
	assert.ErrorContains(t, books.CopyBookFile(file, filepath.Join(h.root, "missing"), path), "create book copy")

	destination := filepath.Join(h.service.BookDirectory("book"), filepath.Base(path))
	require.NoError(t, os.Mkdir(destination, 0o700))
	_, err = h.service.StoreCopy("book", path)
	assert.ErrorContains(t, err, "store book copy")
	_, err = h.service.StoreCopy("book", h.root)
	assert.ErrorContains(t, err, "copy book file")
	files, err := filepath.Glob(filepath.Join(h.service.BookDirectory("book"), ".import-*"))
	require.NoError(t, err)
	assert.Empty(t, files)

	same, err := h.service.StoreCopy("book", destination)
	require.NoError(t, err)
	assert.Equal(t, destination, same)
	h.service.RemoveOtherCopies("missing", "")
}
