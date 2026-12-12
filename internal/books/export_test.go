package books

import (
	"archive/zip"
	"context"

	"github.com/ktsu2i/glint/internal/library"
)

const (
	EpubIndexBatchSize   = epubIndexBatchSize
	MaxBookPageTextBytes = maxBookPageTextBytes
	MaxEPUBCoverBytes    = maxEPUBCoverBytes
	MaxEPUBFileBytes     = maxEPUBFileBytes
	MaxLinkBytes         = maxLinkBytes
)

var (
	CopyBookFile        = copyBookFile
	CoverExtension      = coverExtension
	FileExists          = fileExists
	FirstNonEmpty       = firstNonEmpty
	GuessImageMediaType = guessImageMediaType
	InspectBook         = inspectBook
	InspectEPUB         = inspectEPUB
	InspectEPUBFile     = inspectEPUBFile
	InspectPDF          = inspectPDF
	InspectPDFFile      = inspectPDFFile
	LoadEPUBPackage     = loadEPUBPackage
	NormalizeWhitespace = normalizeWhitespace
	ReadZipFile         = readZipFile
	ResolveCoverItem    = resolveCoverItem
	TruncateUTF8        = truncateUTF8
	XhtmlToPlainText    = xhtmlToPlainText
)

type (
	EpubPackage = epubPackage
)

func (s *Service) BooksDirectory() string { return s.booksDirectory() }

func (s *Service) BookDirectory(id string) string { return s.bookDirectory(id) }

func (s *Service) IsStored(path string) bool { return s.isStored(path) }

func (s *Service) StoreCopy(id, sourcePath string) (string, error) {
	return s.storeCopy(id, sourcePath)
}

func (s *Service) RemoveOtherCopies(id, keep string) { s.removeOtherCopies(id, keep) }

func (s *Service) RefreshSource(ctx context.Context, book library.Book) (library.Book, *epubPackage, error) {
	return s.refreshSource(ctx, book)
}

func (s *Service) IndexEPUBSpine(ctx context.Context, book library.Book, pkg *epubPackage) error {
	return s.indexEPUBSpine(ctx, book, pkg)
}

func (s *Service) ExtractEPUBCover(ctx context.Context, book library.Book, pkg *epubPackage) error {
	return s.extractEPUBCover(ctx, book, pkg)
}

func (pkg *epubPackage) ExtractSpineItemText(reader *zip.Reader, item SpineItem) (spineItemContent, error) {
	return pkg.extractSpineItemText(reader, item)
}

func (pkg *epubPackage) ExtractCover(reader *zip.Reader) ([]byte, string, error) {
	return pkg.extractCover(reader)
}
