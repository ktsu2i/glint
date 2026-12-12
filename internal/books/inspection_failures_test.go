package books_test

import (
	"archive/zip"
	"bytes"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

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

func TestInspectEPUBReportsIOFailures(t *testing.T) {
	dir := t.TempDir()
	_, _, err := books.InspectEPUB(filepath.Join(dir, "missing.epub"))
	assert.ErrorIs(t, err, os.ErrNotExist)
	_, _, err = books.InspectEPUB(dir)
	assert.ErrorContains(t, err, "is a directory")
	_, _, err = books.InspectEPUBFile(inspectionFile{err: os.ErrClosed})
	assert.ErrorIs(t, err, os.ErrClosed)

	path := filepath.Join(dir, "invalid.epub")
	require.NoError(t, os.WriteFile(path, []byte("invalid archive"), 0o600))
	_, _, err = books.InspectBook(path)
	assert.ErrorIs(t, err, zip.ErrFormat)
	_, err = books.LoadEPUBPackage(path)
	assert.ErrorIs(t, err, zip.ErrFormat)

	info, err := os.Stat(path)
	require.NoError(t, err)
	readErr := errors.New("file read failed")
	_, _, err = books.InspectEPUBFile(inspectionFile{Reader: iotest.ErrReader(readErr), info: info})
	assert.ErrorIs(t, err, readErr)

	file, err := os.OpenFile(path, os.O_WRONLY, 0)
	require.NoError(t, err)
	require.NoError(t, file.Truncate(books.MaxEPUBFileBytes))
	require.NoError(t, file.Close())
	_, _, err = books.InspectEPUB(path)
	require.ErrorIs(t, err, zip.ErrFormat, "a file of exactly the size limit is read")
	require.NoError(t, os.Truncate(path, books.MaxEPUBFileBytes+1))
	_, _, err = books.InspectEPUB(path)
	assert.ErrorContains(t, err, "too large")

}

func TestEPUBPackageReportsInvalidArchives(t *testing.T) {
	for _, test := range []struct {
		name  string
		edit  func(map[string]string)
		error string
	}{
		{"missing container", func(files map[string]string) { delete(files, "META-INF/container.xml") }, "read EPUB container.xml"},
		{"invalid container", func(files map[string]string) { files["META-INF/container.xml"] = "<container>" }, "parse EPUB container.xml"},
		{"no package rootfile", func(files map[string]string) {
			files["META-INF/container.xml"] = `<container><rootfiles><rootfile/><rootfile full-path="other" media-type="text/plain"/></rootfiles></container>`
		}, "does not list an OPF rootfile"},
		{"missing OPF", func(files map[string]string) { delete(files, "OEBPS/content.opf") }, "read EPUB OPF"},
		{"invalid OPF", func(files map[string]string) { files["OEBPS/content.opf"] = "<package>" }, "parse EPUB OPF"},
	} {
		t.Run(test.name, func(t *testing.T) {
			path := newSampleEPUB(t, test.edit)
			_, _, err := books.InspectEPUB(path)
			assert.ErrorContains(t, err, test.error)
			_, err = books.LoadEPUBPackage(path)
			assert.ErrorContains(t, err, test.error)
		})
	}
}

func TestInvalidEncryptedPackageIsStillRecognized(t *testing.T) {
	path := newSampleEPUB(t, func(files map[string]string) {
		delete(files, "OEBPS/content.opf")
		files["META-INF/encryption.xml"] = "<encryption/>"
	})
	inspection, pkg, err := books.InspectEPUB(path)
	require.NoError(t, err)
	assert.Nil(t, pkg)
	require.NotNil(t, inspection.Metadata)
	assert.True(t, inspection.Metadata.HasEncryption)

	_, err = books.LoadEPUBPackage(path)
	assert.ErrorIs(t, err, books.ErrEPUBDRMProtected)
}

func TestEPUBPackageHandlesOptionalAndMissingEntries(t *testing.T) {
	path := newSampleEPUB(t, func(files map[string]string) {
		files["META-INF/container.xml"] = strings.ReplaceAll(files["META-INF/container.xml"], "OEBPS/content.opf", "content.opf")
		files["content.opf"] = strings.NewReplacer(
			`idref="chap2"`, `idref="unknown"`,
			"<dc:creator>Author Two</dc:creator>", "<dc:creator> </dc:creator>",
			`<item id="cover-image" href="images/cover.png" media-type="image/png"/>`,
			`<item id="cover-image" href="images/cover.GIF" properties="cover-image"/>`,
		).Replace(files["OEBPS/content.opf"])
		files["images/cover.GIF"] = "GIF89a"
		files["text/chapter1.xhtml"] = "<h1>" + strings.Repeat("見", 400) + "</h1><p>Second<br>line</p>"
	})
	_, pkg, err := books.InspectEPUB(path)
	require.NoError(t, err)
	assert.Equal(t, []string{"Author One"}, pkg.Metadata.Authors)
	require.Len(t, pkg.Spine, 2)

	archive, err := zip.OpenReader(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = archive.Close() })
	section, err := pkg.ExtractSpineItemText(&archive.Reader, pkg.Spine[0])
	require.NoError(t, err)
	assert.Equal(t, strings.Repeat("見", 341), section.Heading)
	assert.Contains(t, section.Text, "Second\nline")
	_, err = pkg.ExtractSpineItemText(&archive.Reader, pkg.Spine[1])
	assert.ErrorContains(t, err, "not found")

	data, media, err := pkg.ExtractCover(&archive.Reader)
	require.NoError(t, err)
	assert.Equal(t, "GIF89a", string(data))
	assert.Equal(t, "image/gif", media)
	pkg.CoverItemHref = "missing.gif"
	_, _, err = pkg.ExtractCover(&archive.Reader)
	assert.ErrorContains(t, err, "not found")
	pkg.CoverItemHref = ""
	data, media, err = pkg.ExtractCover(&archive.Reader)
	require.NoError(t, err)
	assert.Empty(t, data)
	assert.Empty(t, media)
}

func TestUnreadableEPUBEntries(t *testing.T) {
	var data bytes.Buffer
	writer := zip.NewWriter(&data)
	entry, err := writer.CreateRaw(&zip.FileHeader{Name: "unknown", Method: 99})
	require.NoError(t, err)
	_, err = entry.Write(nil)
	require.NoError(t, err)
	compressed, err := writer.Create("broken")
	require.NoError(t, err)
	_, err = io.WriteString(compressed, "valid data")
	require.NoError(t, err)
	require.NoError(t, writer.Close())
	first, err := zip.NewReader(bytes.NewReader(data.Bytes()), int64(data.Len()))
	require.NoError(t, err)
	offset, err := first.File[1].DataOffset()
	require.NoError(t, err)
	data.Bytes()[offset] = 0xff

	reader, err := zip.NewReader(bytes.NewReader(data.Bytes()), int64(data.Len()))
	require.NoError(t, err)
	_, err = books.ReadZipFile(reader, "unknown", 1024)
	assert.ErrorIs(t, err, zip.ErrAlgorithm)
	_, err = (&books.EpubPackage{}).ExtractSpineItemText(reader, books.SpineItem{Href: "broken"})
	assert.ErrorContains(t, err, "read EPUB spine item")
}

func TestEPUBImageTypesAndTextHelpers(t *testing.T) {
	for _, test := range []struct {
		name string
		mime string
		ext  string
	}{
		{"images/cover.JPEG", "image/jpeg", ".jpg"},
		{"images/cover.PNG", "image/png", ".png"},
		{"images/cover.GIF", "image/gif", ".gif"},
		{"images/cover.WEBP", "image/webp", ".webp"},
		{"images/cover.SVG", "image/svg+xml", ".svg"},
		{"images/cover.BMP", "application/octet-stream", ".bmp"},
		{"images.ext/cover", "application/octet-stream", ".png"},
	} {
		t.Run(test.name, func(t *testing.T) {
			assert.Equal(t, test.mime, books.GuessImageMediaType(test.name))
			assert.Equal(t, test.ext, books.CoverExtension(test.mime, test.name))
		})
	}
	assert.Equal(t, "a\nb", books.NormalizeWhitespace("a\r\nb"))
	assert.Equal(t, "本", books.TruncateUTF8("本", 3))
	assert.Empty(t, books.TruncateUTF8("\x80\x80", 1), "a cut never moves before the start")
	assert.Equal(t, "image/png", books.GuessImageMediaType(".png"), "a dot at the start still starts an extension")
	assert.Empty(t, books.FirstNonEmpty([]string{"  "}))
	href, media := books.ResolveCoverItem(nil, "")
	assert.Empty(t, href)
	assert.Empty(t, media)
}
