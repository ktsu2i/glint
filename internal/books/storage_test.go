package books

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestBookCopyReportsFailuresAndCleansUp(t *testing.T) {
	h := newHarness(t)
	path := h.writePDF("Guide.pdf", "%PDF-1.7\nfixture")
	assert.False(t, h.service.isStored("relative.pdf"))
	_, err := h.service.storeCopy("", path)
	assert.ErrorContains(t, err, "empty book id")

	require.NoError(t, os.WriteFile(h.service.booksDirectory(), nil, 0o600))
	_, err = h.service.storeCopy("book", path)
	assert.ErrorContains(t, err, "create book directory")
	require.NoError(t, os.Remove(h.service.booksDirectory()))

	_, err = h.service.storeCopy("book", filepath.Join(h.root, "missing.pdf"))
	assert.ErrorIs(t, err, os.ErrNotExist)

	assert.ErrorIs(t, copyBookFile(inspectionFile{err: os.ErrClosed}, h.root, path), os.ErrClosed)
	file, err := os.Open(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = file.Close() })
	assert.ErrorContains(t, copyBookFile(file, filepath.Join(h.root, "missing"), path), "create book copy")

	destination := filepath.Join(h.service.bookDirectory("book"), filepath.Base(path))
	require.NoError(t, os.Mkdir(destination, 0o700))
	_, err = h.service.storeCopy("book", path)
	assert.ErrorContains(t, err, "store book copy")
	_, err = h.service.storeCopy("book", h.root)
	assert.ErrorContains(t, err, "copy book file")
	files, err := filepath.Glob(filepath.Join(h.service.bookDirectory("book"), ".import-*"))
	require.NoError(t, err)
	assert.Empty(t, files)

	same, err := h.service.storeCopy("book", destination)
	require.NoError(t, err)
	assert.Equal(t, destination, same)
	h.service.removeOtherCopies("missing", "")
}
