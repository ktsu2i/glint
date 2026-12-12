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

const sampleOPF = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Sample Technical Book</dc:title>
    <dc:creator>Author One</dc:creator>
    <dc:creator>Author Two</dc:creator>
    <dc:language>en</dc:language>
    <dc:publisher>Glint Press</dc:publisher>
    <dc:description>A small EPUB used as a test fixture.</dc:description>
    <meta name="cover" content="cover-image"/>
  </metadata>
  <manifest>
    <item id="cover-image" href="images/cover.png" media-type="image/png"/>
    <item id="chap1" href="text/chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="chap2" href="text/chapter2.xhtml" media-type="application/xhtml+xml"/>
    <item id="chap3" href="text/chapter3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chap1"/>
    <itemref idref="chap2"/>
    <itemref idref="chap3"/>
  </spine>
</package>`

func newSampleEPUB(t *testing.T, opts ...func(map[string]string)) string {
	t.Helper()
	files := map[string]string{
		"mimetype": "application/epub+zip",
		"META-INF/container.xml": "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
			"<container version=\"1.0\" xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\">\n" +
			"  <rootfiles><rootfile full-path=\"OEBPS/content.opf\" media-type=\"application/oebps-package+xml\"/></rootfiles>\n" +
			"</container>",
		"OEBPS/content.opf":         sampleOPF,
		"OEBPS/text/chapter1.xhtml": `<?xml version="1.0" encoding="UTF-8"?><html><body><h1>Chapter One</h1><p>Hello evidence.</p><script>ignored.</script></body></html>`,
		"OEBPS/text/chapter2.xhtml": `<?xml version="1.0" encoding="UTF-8"?><html><body><h1>Chapter Two</h1><p>Retrieval pipeline evidence.</p></body></html>`,
		"OEBPS/text/chapter3.xhtml": `<?xml version="1.0" encoding="UTF-8"?><html><body><h1>Chapter Three</h1><p>Mapping repo files to book sections.</p></body></html>`,
		"OEBPS/images/cover.png":    string(pngFixture()),
	}
	for _, opt := range opts {
		opt(files)
	}
	return writeEPUB(t, files)
}

func writeEPUB(t *testing.T, files map[string]string) string {
	t.Helper()
	dir := t.TempDir()
	path := filepath.Join(dir, "sample.epub")
	output, err := os.Create(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = output.Close() })
	writer := zip.NewWriter(output)
	for name, content := range files {
		header := &zip.FileHeader{Name: name, Method: zip.Deflate}
		if name == "mimetype" {
			header.Method = zip.Store
		}
		w, err := writer.CreateHeader(header)
		require.NoError(t, err)
		_, err = w.Write([]byte(content))
		require.NoError(t, err)
	}
	require.NoError(t, writer.Close())
	require.NoError(t, output.Close())
	return path
}

func pngFixture() []byte {
	return append([]byte("\x89PNG\r\n\x1a\n"), []byte("epubcover")...)
}

func TestInspectEPUBParsesMetadataAndSpine(t *testing.T) {
	path := newSampleEPUB(t)
	inspection, pkg, err := books.InspectEPUB(path)
	require.NoError(t, err)
	require.NotNil(t, inspection.Metadata)
	require.NotNil(t, pkg)

	assert.Equal(t, books.BookFormatEPUB, inspection.Format)
	assert.NotEmpty(t, inspection.FileHash)
	assert.Positive(t, inspection.SizeBytes)
	assert.False(t, inspection.Metadata.HasEncryption)
	assert.Equal(t, "Sample Technical Book", inspection.Metadata.Title)
	assert.Equal(t, []string{"Author One", "Author Two"}, inspection.Metadata.Authors)
	assert.Equal(t, "Glint Press", inspection.Metadata.Publisher)
	assert.Equal(t, "images/cover.png", inspection.Metadata.CoverItemHref)
	assert.Len(t, pkg.Spine, 3)
	assert.Equal(t, "text/chapter1.xhtml", pkg.Spine[0].Href)
}

func TestInspectEPUBDetectsEncryption(t *testing.T) {
	path := newSampleEPUB(t, func(files map[string]string) {
		files["META-INF/encryption.xml"] = "<encryption xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\"></encryption>"
	})
	inspection, _, err := books.InspectEPUB(path)
	require.NoError(t, err)
	require.NotNil(t, inspection.Metadata)
	assert.True(t, inspection.Metadata.HasEncryption)
}

func TestInspectBookRejectsDRMProtectedEPUB(t *testing.T) {
	path := newSampleEPUB(t, func(files map[string]string) {
		files["META-INF/encryption.xml"] = "<encryption xmlns=\"urn:oasis:names:tc:opendocument:xmlns:container\"></encryption>"
	})
	_, _, err := books.InspectBook(path)
	assert.ErrorIs(t, err, books.ErrEPUBDRMProtected)
}

func TestInspectBookRejectsUnknownExtensions(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "notes.txt")
	require.NoError(t, os.WriteFile(path, []byte("hello"), 0o600))
	_, _, err := books.InspectBook(path)
	assert.ErrorIs(t, err, books.ErrUnsupportedBookFormat)
}

func TestExtractSpineItemTextStripsScriptsAndKeepsHeadings(t *testing.T) {
	path := newSampleEPUB(t)
	_, pkg, err := books.InspectEPUB(path)
	require.NoError(t, err)

	reader, err := zip.OpenReader(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = reader.Close() })
	content, err := pkg.ExtractSpineItemText(&reader.Reader, pkg.Spine[0])
	require.NoError(t, err)
	assert.Contains(t, content.Text, "Chapter One")
	assert.Contains(t, content.Text, "Hello evidence")
	assert.NotContains(t, content.Text, "ignored")
	assert.Equal(t, "Chapter One", content.Heading)
}

func TestXHTMLHeadingUsesFirstNonEmptySectionHeading(t *testing.T) {
	cases := map[string]struct {
		body    string
		heading string
	}{
		"nested inline markup": {
			body:    `<h2><span>3.2</span>  <em>Channels</em></h2><h1>Later</h1>`,
			heading: "3.2 Channels",
		},
		"skips h4 and empty headings": {
			body:    `<h4>Aside</h4><h1> </h1><h3>Real heading</h3>`,
			heading: "Real heading",
		},
		"no heading": {
			body:    `<p>Only prose.</p>`,
			heading: "",
		},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			content, err := books.XhtmlToPlainText(strings.NewReader("<html><body>" + tc.body + "</body></html>"))
			require.NoError(t, err)
			assert.Equal(t, tc.heading, content.Heading)
		})
	}
}

func TestXHTMLKeepsTextAroundScriptsAndStyles(t *testing.T) {
	content, err := books.XhtmlToPlainText(strings.NewReader(
		"<html><body><p>before</p></style><style>hidden</style><script>ignored</script><p>after</p></body></html>",
	))
	require.NoError(t, err)
	assert.Equal(t, "before\nafter", content.Text)
}

func TestExtractSpineItemTextTruncatesOversizedSection(t *testing.T) {
	large := strings.Repeat("a", books.MaxBookPageTextBytes+1024)
	path := newSampleEPUB(t, func(files map[string]string) {
		files["OEBPS/text/chapter1.xhtml"] = "<html><body><p>" + large + "</p></body></html>"
	})
	_, pkg, err := books.InspectEPUB(path)
	require.NoError(t, err)
	reader, err := zip.OpenReader(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = reader.Close() })
	content, err := pkg.ExtractSpineItemText(&reader.Reader, pkg.Spine[0])
	require.NoError(t, err)
	assert.LessOrEqual(t, len(content.Text), books.MaxBookPageTextBytes)
}

func TestExtractCoverReturnsImageBytes(t *testing.T) {
	path := newSampleEPUB(t)
	_, pkg, err := books.InspectEPUB(path)
	require.NoError(t, err)
	reader, err := zip.OpenReader(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = reader.Close() })
	data, mediaType, err := pkg.ExtractCover(&reader.Reader)
	require.NoError(t, err)
	assert.Equal(t, "image/png", mediaType)
	assert.True(t, bytes.HasPrefix(data, []byte("\x89PNG")))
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
