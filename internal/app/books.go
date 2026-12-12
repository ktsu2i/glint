package app

import (
	"encoding/base64"
	"errors"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/assetserver"
	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/settings"
)

type BooksService struct {
	base
	books   *books.Service
	assets  *assetserver.Server
	dialogs dialogs
	browser browser
	text    localizer
}

func NewBooksService(bookService *books.Service, assets *assetserver.Server, settingsManager *settings.Manager, desktop *application.App) *BooksService {
	return &BooksService{
		books:   bookService,
		assets:  assets,
		dialogs: newDialogs(desktop),
		browser: newBrowser(desktop),
		text:    localizer{settings: settingsManager},
	}
}

// AddBooks asks for one or more book files and adds each to the library.
// When a single file is chosen, a failure is returned as the error.
func (s *BooksService) AddBooks() (AddedBooks, error) {
	added := AddedBooks{Books: []BookFile{}, Failures: []BookAddFailure{}}
	if !s.ready() {
		return added, errNotReady
	}
	paths, err := s.dialogs.chooseBookFiles(s.ctx, s.text.text(s.ctx,
		"Add books to the library",
		"本を本棚へ追加",
	))
	if err != nil {
		return added, err
	}
	// A single book opens in the reader next; books added together stay unread.
	add := s.books.Add
	if len(paths) == 1 {
		add = s.books.Import
	}
	for _, path := range paths {
		opened, err := add(s.ctx, path)
		if err != nil {
			if len(paths) == 1 {
				return added, s.bookError(err)
			}
			added.Failures = append(added.Failures, BookAddFailure{
				Name:    filepath.Base(path),
				Message: s.bookError(err).Error(),
			})
			continue
		}
		added.Books = append(added.Books, s.bookFile(opened))
	}
	return added, nil
}

func (s *BooksService) OpenBook(id string) (BookFile, error) {
	opened, err := s.books.Open(s.context(), id)
	if err != nil {
		return BookFile{}, s.bookError(err)
	}
	return s.bookFile(opened), nil
}

func (s *BooksService) RelinkBook(id string) (BookFile, error) {
	if !s.ready() {
		return BookFile{}, errNotReady
	}
	path, err := s.dialogs.chooseBookFile(s.ctx, s.text.text(s.ctx,
		"Choose the book file again",
		"ファイルを再選択",
	))
	if err != nil || path == "" {
		return BookFile{}, err
	}
	opened, err := s.books.Relink(s.ctx, id, path)
	if err != nil {
		return BookFile{}, s.bookError(err)
	}
	return s.bookFile(opened), nil
}

// OpenLink opens a web or email link found in a book in the user's default app.
func (s *BooksService) OpenLink(url string) error {
	if !s.ready() {
		return errNotReady
	}
	link, err := books.ExternalLink(url)
	if err != nil {
		return s.bookError(err)
	}
	return s.browser.openURL(s.ctx, link)
}

func (s *BooksService) RenameBook(id, name string) (BookSummary, error) {
	entry, err := s.books.Rename(s.context(), id, name)
	if err != nil {
		return BookSummary{}, s.bookError(err)
	}
	return s.bookSummary(entry), nil
}

// RemoveBook asks for confirmation and reports whether the book was removed.
func (s *BooksService) RemoveBook(id string) (bool, error) {
	if !s.ready() {
		return false, errNotReady
	}
	book, err := s.books.Get(s.ctx, id)
	if err != nil {
		return false, s.bookError(err)
	}
	confirmed, err := s.dialogs.confirm(s.ctx, confirmation{
		title: s.text.text(s.ctx, "Remove from library", "本棚から削除"),
		message: s.text.text(s.ctx,
			fmt.Sprintf("Remove “%s” from the library?\nThe source file itself will remain.", book.Display()),
			fmt.Sprintf("「%s」を本棚から削除しますか？\n元のファイル自体は残ります。", book.Display()),
		),
		accept:      s.text.text(s.ctx, "Remove", "削除"),
		cancel:      s.text.text(s.ctx, "Cancel", "キャンセル"),
		destructive: true,
	})
	if err != nil {
		return false, fmt.Errorf("confirm book removal: %w", err)
	}
	if !confirmed {
		return false, nil
	}
	if err := s.books.Remove(s.ctx, id); err != nil {
		return false, s.bookError(err)
	}
	return true, nil
}

func (s *BooksService) ListBooks() ([]BookSummary, error) {
	entries, err := s.books.List(s.context())
	if err != nil {
		return nil, err
	}
	summaries := make([]BookSummary, 0, len(entries))
	for _, entry := range entries {
		summaries = append(summaries, s.bookSummary(entry))
	}
	return summaries, nil
}

func (s *BooksService) SaveReadingPosition(bookID string, pageNumber, pageCount int, cfi string) error {
	return s.books.SaveReadingPosition(s.context(), bookID, pageNumber, pageCount, cfi)
}

func (s *BooksService) SaveBindingDirection(bookID, direction string) error {
	return s.bookError(s.books.SaveBindingDirection(s.context(), bookID, direction))
}

func (s *BooksService) SavePageLayout(bookID, layout string) error {
	return s.bookError(s.books.SavePageLayout(s.context(), bookID, layout))
}

func (s *BooksService) ListBookmarks(bookID string) ([]BookBookmark, error) {
	bookmarks, err := s.books.ListBookmarks(s.context(), bookID)
	if err != nil {
		return nil, err
	}
	output := make([]BookBookmark, len(bookmarks))
	for i, bookmark := range bookmarks {
		output[i] = toBookBookmark(bookmark)
	}
	return output, nil
}

func (s *BooksService) AddBookmark(bookID string, input BookmarkInput) (BookBookmark, error) {
	bookmark, err := s.books.AddBookmark(s.context(), bookID, input.toNewBookmark())
	if errors.Is(err, library.ErrInvalidBookmark) {
		return BookBookmark{}, s.text.error(s.context(),
			"The bookmark is outside this book.",
			"ブックマークの位置がこの本の範囲外です。",
		)
	}
	if err != nil {
		return BookBookmark{}, err
	}
	return toBookBookmark(bookmark), nil
}

func (s *BooksService) RemoveBookmark(bookID string, location BookmarkLocation) error {
	if err := s.books.RemoveBookmark(s.context(), bookID, location.toLibrary()); err != nil {
		return s.bookError(err)
	}
	return nil
}

func (s *BooksService) ListHighlights(bookID string) ([]BookHighlight, error) {
	highlights, err := s.books.ListHighlights(s.context(), bookID)
	if err != nil {
		return nil, s.bookError(err)
	}
	output := make([]BookHighlight, len(highlights))
	for i, highlight := range highlights {
		output[i] = toBookHighlight(highlight)
	}
	return output, nil
}

func (s *BooksService) AddHighlight(bookID string, input HighlightInput) (BookHighlight, error) {
	highlight, err := s.books.AddHighlight(s.context(), bookID, input.toNewHighlight())
	if err != nil {
		return BookHighlight{}, s.bookError(err)
	}
	return toBookHighlight(highlight), nil
}

func (s *BooksService) ChangeHighlightColor(bookID string, id int64, color string) (BookHighlight, error) {
	highlight, err := s.books.ChangeHighlightColor(s.context(), bookID, id, color)
	if err != nil {
		return BookHighlight{}, s.bookError(err)
	}
	return toBookHighlight(highlight), nil
}

func (s *BooksService) ChangeHighlightNote(bookID string, id int64, note string) (BookHighlight, error) {
	highlight, err := s.books.ChangeHighlightNote(s.context(), bookID, id, note)
	if err != nil {
		return BookHighlight{}, s.bookError(err)
	}
	return toBookHighlight(highlight), nil
}

func (s *BooksService) RemoveHighlight(bookID string, id int64) error {
	if err := s.books.RemoveHighlight(s.context(), bookID, id); err != nil {
		return s.bookError(err)
	}
	return nil
}

func (s *BooksService) SaveBookSegments(bookID string, segments []BookSegmentInput, total int) (int, error) {
	inputs := make([]library.BookSegment, len(segments))
	for i, segment := range segments {
		inputs[i] = library.BookSegment{
			Ordinal:     segment.Ordinal,
			Location:    segment.Location,
			HeadingPath: segment.HeadingPath,
			Text:        segment.Text,
		}
	}
	count, err := s.books.SaveSegments(s.context(), bookID, inputs, total)
	if err != nil {
		return 0, s.bookError(err)
	}
	return count, nil
}

func (s *BooksService) PendingIndexBooks() ([]IndexTarget, error) {
	targets, err := s.books.PendingIndexTargets(s.context())
	if err != nil {
		return nil, err
	}
	output := make([]IndexTarget, 0, len(targets))
	for _, target := range targets {
		output = append(output, IndexTarget{
			ID:          target.Book.ID,
			URL:         s.registerBook(target.Book),
			NextSegment: target.NextSegment,
			Total:       target.Total,
		})
	}
	return output, nil
}

func (s *BooksService) SearchBook(bookID, query string) ([]BookSearchResult, error) {
	results, err := s.books.SearchBook(s.context(), bookID, query)
	if err != nil {
		return nil, s.bookError(err)
	}
	return toBookSearchResults(results), nil
}

func (s *BooksService) SearchLibrary(query string) ([]LibrarySearchHit, error) {
	hits, err := s.books.SearchLibrary(s.context(), query)
	if err != nil {
		return nil, s.bookError(err)
	}
	output := make([]LibrarySearchHit, 0, len(hits))
	for _, hit := range hits {
		output = append(output, LibrarySearchHit{
			Book:         s.bookSummary(hit.Entry),
			TotalMatches: hit.TotalMatches,
			Pages:        toBookSearchResults(hit.Segments),
		})
	}
	return output, nil
}

// SaveBookCover stores a cover the frontend rendered with PDF.js, sent as a PNG data URL.
func (s *BooksService) SaveBookCover(bookID, dataURL string) error {
	content, err := decodePNGDataURL(dataURL)
	if err != nil {
		return err
	}
	return s.books.SaveCover(s.context(), bookID, content)
}

func (s *BooksService) MarkBookCoverFailed(bookID string) error {
	return s.books.MarkCoverFailed(s.context(), bookID)
}

func (s *BooksService) bookFile(opened books.OpenedBook) BookFile {
	book := opened.Book
	coverStatus := book.CoverThumbnailStatus
	if coverStatus == "failed" {
		coverStatus = "pending"
	}
	file := BookFile{
		ID:               book.ID,
		Title:            book.Display(),
		Name:             book.FileName,
		URL:              s.registerBook(book),
		Format:           book.Format,
		Size:             book.SizeBytes,
		InitialPage:      max(1, book.LastPage),
		InitialCFI:       book.LastCFI,
		BindingDirection: book.BindingDirection,
		PageLayout:       book.PageLayout,
		IndexedPageCount: opened.IndexedSegments,
		NextSegment:      opened.NextSegment,
		CoverStatus:      coverStatus,
	}
	if len(opened.Spine) > 0 {
		file.SpineItems = make([]SpineItem, len(opened.Spine))
		for i, item := range opened.Spine {
			file.SpineItems[i] = SpineItem(item)
		}
	}
	return file
}

func (s *BooksService) bookSummary(entry books.Entry) BookSummary {
	summary := BookSummary{
		ID:          entry.ID,
		Title:       entry.Display(),
		FileName:    entry.FileName,
		Format:      entry.Format,
		Size:        entry.SizeBytes,
		PageCount:   entry.PageCount,
		LastPage:    entry.LastPage,
		ImportedAt:  entry.ImportedAt,
		LastOpened:  entry.LastOpenedAt,
		CoverStatus: entry.CoverThumbnailStatus,
		Available:   entry.Available,
	}
	if entry.CoverThumbnailStatus == "ready" {
		summary.CoverURL = s.assets.Register(entry.CoverThumbnailPath, coverContentType(entry.CoverThumbnailPath))
	}
	return summary
}

func (s *BooksService) registerBook(book library.Book) string {
	return s.assets.Register(book.SourcePath, bookContentType(book.Format))
}

func (s *BooksService) bookError(err error) error {
	ctx := s.context()
	switch {
	case errors.Is(err, library.ErrBookNotFound):
		return s.text.error(ctx,
			"The book is no longer in the library.",
			"この本は本棚にありません。",
		)
	case errors.Is(err, books.ErrSourceMissing):
		return s.text.error(ctx,
			"The book could not be found. Choose the file again from the library.",
			"本のファイルが見つかりません。本棚からファイルを再選択してください。",
		)
	case errors.Is(err, books.ErrFormatMismatch):
		return s.text.error(ctx,
			"The file format does not match this library entry.",
			"ファイルの形式が本棚の記録と一致しません。",
		)
	case errors.Is(err, books.ErrEPUBDRMProtected):
		return s.text.error(ctx,
			"This EPUB is DRM-protected and cannot be opened.",
			"このEPUBはDRM保護されているため開けません。",
		)
	case errors.Is(err, books.ErrInvalidPDF):
		return s.text.error(ctx,
			"This file is not a valid PDF and cannot be imported.",
			"このファイルは正しいPDFではないため取り込めません。",
		)
	case errors.Is(err, books.ErrUnsupportedBookFormat):
		return s.text.error(ctx,
			"Glint can only import PDF or EPUB files.",
			"PDF または EPUB のみ取り込めます。",
		)
	case errors.Is(err, books.ErrUnsupportedLink):
		return s.text.error(ctx,
			"Only web and email links can be opened.",
			"開けるのは Web とメールのリンクだけです。",
		)
	case errors.Is(err, library.ErrInvalidDisplayName):
		return s.text.error(ctx,
			"Book names must be between 1 and 200 characters.",
			"本の名前は1〜200文字で入力してください。",
		)
	case errors.Is(err, library.ErrInvalidCollectionName):
		return s.text.error(ctx,
			"Collection names must be between 1 and 100 characters.",
			"コレクション名は1〜100文字で入力してください。",
		)
	case errors.Is(err, library.ErrCollectionNameTaken):
		return s.text.error(ctx,
			"A collection with this name already exists.",
			"同じ名前のコレクションがすでにあります。",
		)
	case errors.Is(err, library.ErrCollectionNotFound):
		return s.text.error(ctx,
			"The collection no longer exists.",
			"このコレクションは見つかりません。",
		)
	case errors.Is(err, library.ErrInvalidBookmark):
		return s.text.error(ctx, "The bookmark is invalid.", "ブックマークの内容が不正です。")
	case errors.Is(err, library.ErrInvalidHighlight):
		return s.text.error(ctx,
			"The highlight could not be saved. Select up to 10,000 characters.",
			"ハイライトを保存できませんでした。10,000文字以内で選択してください。",
		)
	case errors.Is(err, library.ErrInvalidHighlightNote):
		return s.text.error(ctx,
			"The note could not be saved. Write up to 10,000 characters.",
			"メモを保存できませんでした。10,000文字以内で入力してください。",
		)
	case errors.Is(err, library.ErrHighlightNotFound):
		return s.text.error(ctx,
			"The highlight no longer exists.",
			"ハイライトが見つかりません。",
		)
	case errors.Is(err, library.ErrInvalidBindingDirection):
		return s.text.error(ctx,
			"The binding direction must be left or right.",
			"綴じ方向は左綴じか右綴じを指定してください。",
		)
	case errors.Is(err, library.ErrInvalidPageLayout):
		return s.text.error(ctx,
			"The page layout must be single page or spread.",
			"ページレイアウトは片開きか両開きを指定してください。",
		)
	case errors.Is(err, library.ErrInvalidSegmentBatch):
		return s.text.error(ctx, "The book index data is invalid.", "本の索引データが不正です。")
	case errors.Is(err, library.ErrInvalidBookSearchQuery):
		return s.text.error(ctx,
			"Search terms must be between 1 and 200 characters.",
			"検索語は1〜200文字で入力してください。",
		)
	default:
		return err
	}
}

func decodePNGDataURL(dataURL string) ([]byte, error) {
	const prefix = "data:image/png;base64,"
	encoded, ok := strings.CutPrefix(dataURL, prefix)
	if !ok {
		return nil, errors.New("cover must be a PNG data URL")
	}
	if base64.StdEncoding.DecodedLen(len(encoded)) > books.MaxCoverBytes {
		return nil, errors.New("cover image is too large")
	}
	content, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return nil, fmt.Errorf("decode cover image: %w", err)
	}
	return content, nil
}

func bookContentType(format string) string {
	if format == books.BookFormatEPUB {
		return "application/epub+zip"
	}
	return "application/pdf"
}

func coverContentType(path string) string {
	switch strings.ToLower(filepath.Ext(path)) {
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	case ".svg":
		return "image/svg+xml"
	}
	return "image/png"
}
