package app_test

import (
	"archive/zip"
	"context"
	"encoding/base64"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/assetserver"
	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/settings"
)

var pngDataURL = "data:image/png;base64," + base64.StdEncoding.EncodeToString(
	append([]byte("\x89PNG\r\n\x1a\n"), []byte("cover")...),
)

type fakeDialogs struct {
	path          string
	paths         []string
	chooseErr     error
	confirmed     bool
	confirmErr    error
	beforeConfirm func()
	asked         []app.Confirmation
	titles        []string
}

func (f *fakeDialogs) ChooseBookFile(_ context.Context, title string) (string, error) {
	f.titles = append(f.titles, title)
	return f.path, nil
}

// ChooseBookFiles returns paths, or path alone when paths is unset.
func (f *fakeDialogs) ChooseBookFiles(_ context.Context, title string) ([]string, error) {
	f.titles = append(f.titles, title)
	if f.chooseErr != nil {
		return nil, f.chooseErr
	}
	if f.paths != nil {
		return f.paths, nil
	}
	if f.path == "" {
		return nil, nil
	}
	return []string{f.path}, nil
}

func (f *fakeDialogs) Confirm(_ context.Context, request app.Confirmation) (bool, error) {
	f.asked = append(f.asked, request)
	if f.beforeConfirm != nil {
		f.beforeConfirm()
	}
	return f.confirmed, f.confirmErr
}

type harness struct {
	t        *testing.T
	root     string
	assets   *assetserver.Server
	store    *library.Store
	settings *settings.Manager
	dialogs  *fakeDialogs
	service  *app.BooksService
}

func newHarness(t *testing.T) *harness {
	t.Helper()
	root := t.TempDir()
	dataDir := filepath.Join(root, "data")
	require.NoError(t, os.MkdirAll(dataDir, 0o700))
	store := library.New(filepath.Join(dataDir, "library.sqlite3"))
	require.NoError(t, store.Connect())
	t.Cleanup(func() { _ = store.Close() })
	assets := assetserver.New()
	manager := settings.NewManager(store)
	service := app.NewBooksService(books.New(store, dataDir), assets, manager, nil)
	dialogs := &fakeDialogs{}
	service.SetDialogs(dialogs)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))
	return &harness{t: t, root: root, assets: assets, store: store, settings: manager, dialogs: dialogs, service: service}
}

func (h *harness) writePDF(name, body string) string {
	path := filepath.Join(h.root, name)
	require.NoError(h.t, os.WriteFile(path, []byte(body), 0o600))
	return path
}

func (h *harness) importPDF(name string) app.BookFile {
	h.t.Helper()
	h.dialogs.path = h.writePDF(name, "%PDF-1.7\nfixture")
	book, err := h.addBook()
	require.NoError(h.t, err)
	return book
}

// addBook adds the one file the fake dialog returns.
func (h *harness) addBook() (app.BookFile, error) {
	added, err := h.service.AddBooks()
	if err != nil || len(added.Books) == 0 {
		return app.BookFile{}, err
	}
	require.Len(h.t, added.Books, 1)
	assert.Empty(h.t, added.Failures)
	return added.Books[0], nil
}

func (h *harness) useJapanese() {
	h.t.Helper()
	_, err := h.settings.SaveLanguage(h.t.Context(), settings.SaveLanguageSettingsRequest{
		Language: settings.LanguageJapanese,
	})
	require.NoError(h.t, err)
}

func (h *harness) get(url string) *httptest.ResponseRecorder {
	request := httptest.NewRequestWithContext(h.t.Context(), http.MethodGet, url, nil)
	response := httptest.NewRecorder()
	h.assets.ServeHTTP(response, request)
	return response
}

func TestAddBooksRegistersAssetAndReturnsBookFile(t *testing.T) {
	h := newHarness(t)
	content := "%PDF-1.7\nfixture"

	book := h.importPDF("sample.pdf")
	assert.Equal(t, "sample", book.Title)
	assert.Equal(t, "sample.pdf", book.Name)
	assert.Equal(t, 1, book.InitialPage)
	assert.True(t, strings.HasPrefix(book.URL, assetserver.BookRoutePrefix))
	assert.Equal(t, []string{"Add books to the library"}, h.dialogs.titles)

	response := h.get(book.URL)
	assert.Equal(t, http.StatusOK, response.Code)
	assert.Equal(t, content, response.Body.String())
}

func TestAddBooksDoesNothingWhenDialogIsCancelled(t *testing.T) {
	h := newHarness(t)
	added, err := h.service.AddBooks()
	require.NoError(t, err)
	assert.Empty(t, added.Books)
	assert.Empty(t, added.Failures)
	assert.NotNil(t, added.Books)
	assert.NotNil(t, added.Failures)
}

func TestAddBooksReturnsDialogFailure(t *testing.T) {
	h := newHarness(t)
	h.dialogs.chooseErr = errors.New("file picker failed")
	added, err := h.service.AddBooks()
	assert.ErrorIs(t, err, h.dialogs.chooseErr)
	assert.Empty(t, added.Books)
}

func TestAddBooksAddsEverySelectedFileAndReportsFailures(t *testing.T) {
	h := newHarness(t)
	h.dialogs.paths = []string{
		h.writePDF("First.pdf", "%PDF-1.7\nfirst"),
		h.writePDF("notes.txt", "plain"),
		writeTestEPUB(t, h.root),
		h.writePDF("broken.pdf", "not a pdf"),
	}
	added, err := h.service.AddBooks()
	require.NoError(t, err)
	require.Len(t, added.Books, 2)
	assert.Equal(t, "First.pdf", added.Books[0].Name)
	assert.Equal(t, "pdf", added.Books[0].Format)
	assert.Equal(t, "epub", added.Books[1].Format)
	assert.Equal(t, []app.BookAddFailure{
		{Name: "notes.txt", Message: "Glint can only import PDF or EPUB files."},
		{Name: "broken.pdf", Message: "This file is not a valid PDF and cannot be imported."},
	}, added.Failures)
	for _, book := range added.Books {
		assert.Equal(t, http.StatusOK, h.get(book.URL).Code)
	}
	listed, err := h.service.ListBooks()
	require.NoError(t, err)
	require.Len(t, listed, 2)
	for _, book := range listed {
		assert.Empty(t, book.LastOpened, "books added together stay unread")
	}

	h.useJapanese()
	h.dialogs.paths = []string{h.writePDF("notes.txt", "plain"), h.writePDF("Second.pdf", "%PDF-1.7\nsecond")}
	added, err = h.service.AddBooks()
	require.NoError(t, err)
	require.Len(t, added.Books, 1)
	assert.Equal(t, []app.BookAddFailure{
		{Name: "notes.txt", Message: "PDF または EPUB のみ取り込めます。"},
	}, added.Failures)
}

func TestDialogMethodsRequireStartup(t *testing.T) {
	service := app.NewBooksService(nil, nil, nil, nil)
	_, err := service.AddBooks()
	assert.ErrorIs(t, err, app.ErrNotReady)
	_, err = service.RelinkBook("id")
	assert.ErrorIs(t, err, app.ErrNotReady)
	_, err = service.RemoveBook("id")
	assert.ErrorIs(t, err, app.ErrNotReady)
	_, err = service.RemoveCollection(1)
	assert.ErrorIs(t, err, app.ErrNotReady)
}

func TestListBooksServesCoverAndKeepsReadingPosition(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	require.NoError(t, h.service.SaveReadingPosition(book.ID, 3, 8, ""))
	require.NoError(t, h.service.SaveBookCover(book.ID, pngDataURL))

	summaries, err := h.service.ListBooks()
	require.NoError(t, err)
	require.Len(t, summaries, 1)
	assert.Equal(t, 3, summaries[0].LastPage)
	assert.Equal(t, "ready", summaries[0].CoverStatus)
	assert.True(t, summaries[0].Available)
	response := h.get(summaries[0].CoverURL)
	assert.Equal(t, http.StatusOK, response.Code)
	assert.Equal(t, "image/png", response.Header().Get("Content-Type"))

	opened, err := h.service.OpenBook(book.ID)
	require.NoError(t, err)
	assert.Equal(t, 3, opened.InitialPage)
}

func TestSaveBookCoverRejectsInvalidDataURL(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Cover.pdf")
	assert.ErrorContains(t, h.service.SaveBookCover(book.ID, "data:text/plain;base64,SGk="), "PNG data URL")
	assert.ErrorContains(t, h.service.SaveBookCover(book.ID, "data:image/png;base64,!!!"), "decode")
	notPNG := "data:image/png;base64," + base64.StdEncoding.EncodeToString([]byte("plain"))
	assert.ErrorIs(t, h.service.SaveBookCover(book.ID, notPNG), books.ErrInvalidCover)
}

func TestOpenBookReportsMissingSourceWithoutExposingPath(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Moved.pdf")
	stored := filepath.Join(h.root, "data", "books", book.ID, "Moved.pdf")
	require.NoError(t, os.Remove(stored))

	_, err := h.service.OpenBook(book.ID)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "could not be found")
	assert.NotContains(t, err.Error(), stored)

	h.useJapanese()
	_, err = h.service.OpenBook(book.ID)
	assert.EqualError(t, err, "本のファイルが見つかりません。本棚からファイルを再選択してください。")
}

func TestRemoveBookAsksForConfirmationInSavedLanguage(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Removable.pdf")
	h.useJapanese()

	removed, err := h.service.RemoveBook(book.ID)
	require.NoError(t, err)
	assert.False(t, removed, "cancelling the dialog keeps the book")
	require.Len(t, h.dialogs.asked, 1)
	assert.Equal(t, "削除", h.dialogs.asked[0].Accept)
	assert.True(t, h.dialogs.asked[0].Destructive)
	assert.Contains(t, h.dialogs.asked[0].Message, "「Removable」")

	h.dialogs.confirmed = true
	removed, err = h.service.RemoveBook(book.ID)
	require.NoError(t, err)
	assert.True(t, removed)
	summaries, err := h.service.ListBooks()
	require.NoError(t, err)
	assert.Empty(t, summaries)
	assert.FileExists(t, h.dialogs.path)
}

func TestRemoveBookReportsDialogFailure(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Removable.pdf")
	h.dialogs.confirmErr = errors.New("boom")

	removed, err := h.service.RemoveBook(book.ID)
	assert.False(t, removed)
	assert.ErrorContains(t, err, "confirm book removal")
}

func TestRelinkBookUsesChosenFile(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Relink.pdf")

	h.dialogs.path = h.writePDF("Relinked.pdf", "%PDF-1.7\nfixture")
	relinked, err := h.service.RelinkBook(book.ID)
	require.NoError(t, err)
	assert.Equal(t, "Relinked.pdf", relinked.Name)
	assert.Equal(t, "Choose the book file again", h.dialogs.titles[len(h.dialogs.titles)-1])
}

func TestBookErrorsAreLocalized(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Errors.pdf")

	_, err := h.service.RenameBook(book.ID, "   ")
	assert.EqualError(t, err, "Book names must be between 1 and 200 characters.")
	_, err = h.service.AddBookmark(book.ID, app.BookmarkInput{
		Location: app.BookmarkLocation{PDF: &app.PDFBookmarkLocation{Page: 13}}, PageCount: 12,
	})
	assert.EqualError(t, err, "The bookmark is outside this book.")
	_, err = h.service.SearchBook(book.ID, "   ")
	assert.EqualError(t, err, "Search terms must be between 1 and 200 characters.")
	_, err = h.service.AddHighlight(book.ID, app.HighlightInput{
		Location: app.HighlightLocation{PDF: &app.PDFHighlightLocation{Page: 1}}, PageCount: 2, Color: "yellow", Text: "text",
	})
	assert.EqualError(t, err, "The highlight could not be saved. Select up to 10,000 characters.")

	h.useJapanese()
	_, err = h.service.SearchLibrary("   ")
	assert.EqualError(t, err, "検索語は1〜200文字で入力してください。")
	h.dialogs.path = h.writePDF("notes.txt", "plain")
	_, err = h.addBook()
	assert.EqualError(t, err, "PDF または EPUB のみ取り込めます。")
	h.dialogs.path = h.writePDF("no-header.pdf", "not a pdf")
	_, err = h.addBook()
	assert.EqualError(t, err, "このファイルは正しいPDFではないため取り込めません。")
}

func TestSearchAndIndexReturnDTOs(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Searchable.pdf")

	count, err := h.service.SaveBookSegments(book.ID, []app.BookSegmentInput{
		{Ordinal: 1, Location: "page:1", Text: "Evidence from the first page."},
		{Ordinal: 2, Location: "page:2", Text: "A retrieval pipeline returns evidence."},
	}, 3)
	require.NoError(t, err)
	assert.Equal(t, 2, count)

	results, err := h.service.SearchBook(book.ID, "retrieval evidence")
	require.NoError(t, err)
	require.Len(t, results, 1)
	assert.Equal(t, 2, results[0].PageNumber)
	assert.Equal(t, "page:2", results[0].Location)

	hits, err := h.service.SearchLibrary("retrieval")
	require.NoError(t, err)
	require.Len(t, hits, 1)
	assert.Equal(t, book.ID, hits[0].Book.ID)
	assert.Equal(t, "Searchable", hits[0].Book.Title)

	targets, err := h.service.PendingIndexBooks()
	require.NoError(t, err)
	require.Len(t, targets, 1)
	assert.Equal(t, book.URL, targets[0].URL)
	assert.Equal(t, 3, targets[0].NextSegment)
}

func TestHighlightsRoundTripAsDTOs(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Highlights.pdf")
	rects := []app.HighlightRect{{X: 0.12, Y: 0.3, Width: 0.5, Height: 0.025}}

	location := app.HighlightLocation{PDF: &app.PDFHighlightLocation{Page: 2, Rects: rects}}
	saved, err := h.service.AddHighlight(book.ID, app.HighlightInput{
		Location: location, PageCount: 5, Color: "pink", Text: "an idea worth keeping",
	})
	require.NoError(t, err)
	assert.Equal(t, location, saved.Location)
	assert.Equal(t, "pink", saved.Color)

	listed, err := h.service.ListHighlights(book.ID)
	require.NoError(t, err)
	assert.Equal(t, []app.BookHighlight{saved}, listed)

	changed, err := h.service.ChangeHighlightColor(book.ID, saved.ID, "green")
	require.NoError(t, err)
	assert.Equal(t, "green", changed.Color)
	assert.Equal(t, location, changed.Location)

	noted, err := h.service.ChangeHighlightNote(book.ID, saved.ID, " a note ")
	require.NoError(t, err)
	assert.Equal(t, "a note", noted.Note)
	assert.Equal(t, "green", noted.Color)
	listed, err = h.service.ListHighlights(book.ID)
	require.NoError(t, err)
	assert.Equal(t, []app.BookHighlight{noted}, listed)
	_, err = h.service.ChangeHighlightNote(book.ID, saved.ID, strings.Repeat("x", 10_001))
	assert.EqualError(t, err, "The note could not be saved. Write up to 10,000 characters.")

	require.NoError(t, h.service.RemoveHighlight(book.ID, saved.ID))
	_, err = h.service.ChangeHighlightColor(book.ID, saved.ID, "green")
	assert.EqualError(t, err, "The highlight no longer exists.")
	_, err = h.service.ChangeHighlightNote(book.ID, saved.ID, "note")
	assert.EqualError(t, err, "The highlight no longer exists.")
	listed, err = h.service.ListHighlights(book.ID)
	require.NoError(t, err)
	assert.Empty(t, listed)

	h.useJapanese()
	_, err = h.service.AddHighlight(book.ID, app.HighlightInput{
		Location: app.HighlightLocation{PDF: &app.PDFHighlightLocation{Page: 1}}, PageCount: 5, Color: "pink", Text: "x",
	})
	assert.EqualError(t, err, "ハイライトを保存できませんでした。10,000文字以内で選択してください。")
	_, err = h.service.ChangeHighlightNote(book.ID, 1, strings.Repeat("x", 10_001))
	assert.EqualError(t, err, "メモを保存できませんでした。10,000文字以内で入力してください。")
}

func TestEPUBHighlightsRoundTripAsDTOs(t *testing.T) {
	h := newHarness(t)
	h.dialogs.path = writeTestEPUB(t, h.root)
	book, err := h.addBook()
	require.NoError(t, err)
	require.Equal(t, "epub", book.Format)

	location := app.HighlightLocation{EPUB: &app.EPUBHighlightLocation{Section: 1, CFI: "epubcfi(/6/2!/4/10,/1:0,/1:9)"}}
	saved, err := h.service.AddHighlight(book.ID, app.HighlightInput{
		Location: location, PageCount: 1, Color: "yellow", Text: "Paragraph",
	})
	require.NoError(t, err)
	assert.Equal(t, location, saved.Location)

	listed, err := h.service.ListHighlights(book.ID)
	require.NoError(t, err)
	assert.Equal(t, []app.BookHighlight{saved}, listed)

	location.PDF = &app.PDFHighlightLocation{Page: 1, Rects: []app.HighlightRect{{X: 0.1, Y: 0.1, Width: 0.2, Height: 0.02}}}
	_, err = h.service.AddHighlight(book.ID, app.HighlightInput{
		Location: location, PageCount: 1, Color: "yellow", Text: "Paragraph",
	})
	require.Error(t, err, "a location names exactly one format")
}

func TestBookmarksRoundTripAsDTOs(t *testing.T) {
	h := newHarness(t)
	h.dialogs.path = writeTestEPUB(t, h.root)
	book, err := h.addBook()
	require.NoError(t, err)

	location := app.BookmarkLocation{EPUB: &app.EPUBBookmarkLocation{Section: 1, CFI: "epubcfi(/6/2!/4/10/1:0)", Progress: 0.4}}
	saved, err := h.service.AddBookmark(book.ID, app.BookmarkInput{Location: location, PageCount: 1})
	require.NoError(t, err)
	assert.Equal(t, location, saved.Location)

	listed, err := h.service.ListBookmarks(book.ID)
	require.NoError(t, err)
	assert.Equal(t, []app.BookBookmark{saved}, listed)

	_, err = h.service.AddBookmark(book.ID, app.BookmarkInput{PageCount: 1})
	assert.EqualError(t, err, "The bookmark is outside this book.", "a bookmark needs a location")

	require.NoError(t, h.service.RemoveBookmark(book.ID, location))
	listed, err = h.service.ListBookmarks(book.ID)
	require.NoError(t, err)
	assert.Empty(t, listed)
}

func TestOpenBookRestoresEPUBPlaceAndBindingDirection(t *testing.T) {
	h := newHarness(t)
	h.dialogs.path = writeTestEPUB(t, h.root)
	book, err := h.addBook()
	require.NoError(t, err)
	assert.Empty(t, book.InitialCFI)
	assert.Equal(t, "ltr", book.BindingDirection)

	const cfi = "epubcfi(/6/2!/4/10/1:4)"
	require.NoError(t, h.service.SaveReadingPosition(book.ID, 1, 1, cfi))
	require.NoError(t, h.service.SaveBindingDirection(book.ID, "rtl"))

	opened, err := h.service.OpenBook(book.ID)
	require.NoError(t, err)
	assert.Equal(t, 1, opened.InitialPage)
	assert.Equal(t, cfi, opened.InitialCFI)
	assert.Equal(t, "rtl", opened.BindingDirection)

	assert.EqualError(t, h.service.SaveBindingDirection(book.ID, "up"), "The binding direction must be left or right.")
	h.useJapanese()
	assert.EqualError(t, h.service.SaveBindingDirection(book.ID, "up"), "綴じ方向は左綴じか右綴じを指定してください。")
}

func TestOpenBookRestoresPageLayout(t *testing.T) {
	h := newHarness(t)
	h.dialogs.path = writeTestEPUB(t, h.root)
	book, err := h.addBook()
	require.NoError(t, err)
	assert.Empty(t, book.PageLayout)

	require.NoError(t, h.service.SavePageLayout(book.ID, "spread"))
	opened, err := h.service.OpenBook(book.ID)
	require.NoError(t, err)
	assert.Equal(t, "spread", opened.PageLayout)

	settingsService := app.NewSettingsService(h.settings, nil, nil, nil)
	require.NoError(t, settingsService.ServiceStartup(t.Context(), application.ServiceOptions{}))
	_, err = settingsService.SavePageLayoutSettings(app.PageLayoutSettings{DefaultLayout: "single"})
	require.NoError(t, err)
	opened, err = h.service.OpenBook(book.ID)
	require.NoError(t, err)
	assert.Empty(t, opened.PageLayout, "changing the default overrides the layout saved for the book")

	assert.EqualError(t, h.service.SavePageLayout(book.ID, "scroll"), "The page layout must be single page or spread.")
	h.useJapanese()
	assert.EqualError(t, h.service.SavePageLayout(book.ID, "scroll"), "ページレイアウトは片開きか両開きを指定してください。")
}

func writeTestEPUB(t *testing.T, dir string) string {
	t.Helper()
	path := filepath.Join(dir, "Reflowable.epub")
	output, err := os.Create(path)
	require.NoError(t, err)
	writer := zip.NewWriter(output)
	for name, content := range map[string]string{
		"mimetype": "application/epub+zip",
		"META-INF/container.xml": `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container">` +
			`<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
		"OEBPS/content.opf": `<package xmlns="http://www.idpf.org/2007/opf"><metadata/>` +
			`<manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/></manifest>` +
			`<spine><itemref idref="c1"/></spine></package>`,
		"OEBPS/c1.xhtml": `<html><body><h1>One</h1><p>Paragraph text.</p></body></html>`,
	} {
		entry, err := writer.Create(name)
		require.NoError(t, err)
		_, err = entry.Write([]byte(content))
		require.NoError(t, err)
	}
	require.NoError(t, writer.Close())
	require.NoError(t, output.Close())
	return path
}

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
