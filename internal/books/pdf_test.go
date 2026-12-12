package books_test

import (
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/stretchr/testify/assert"

	"github.com/ktsu2i/glint/internal/books"
)

type inspectionFile struct {
	io.Reader
	io.ReaderAt
	info os.FileInfo
	err  error
}

func (f inspectionFile) Stat() (os.FileInfo, error) {
	return f.info, f.err
}

func TestInspectPDFReportsIOFailures(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "missing.pdf")
	_, _, err := books.InspectPDF(missing)
	assert.ErrorIs(t, err, os.ErrNotExist)

	_, _, err = books.InspectPDFFile(inspectionFile{Reader: strings.NewReader("%P")})
	assert.ErrorIs(t, err, io.ErrUnexpectedEOF)

	readErr := errors.New("file read failed")
	_, _, err = books.InspectPDFFile(inspectionFile{Reader: io.MultiReader(strings.NewReader("%PDF-"), iotest.ErrReader(readErr))})
	assert.ErrorIs(t, err, readErr)
	assert.ErrorContains(t, err, "hash selected PDF")

	_, _, err = books.InspectPDFFile(inspectionFile{Reader: strings.NewReader("%PDF-"), err: os.ErrClosed})
	assert.ErrorIs(t, err, os.ErrClosed)
	assert.ErrorContains(t, err, "inspect selected PDF")
	assert.False(t, books.FileExists(""))
}
