package books

import (
	"context"
	"errors"
	"strings"

	"github.com/ktsu2i/glint/internal/library"
)

var (
	ErrChapterNotFound    = errors.New("chapter not found")
	ErrNoOpenedBook       = errors.New("no book has been opened yet")
	ErrInvalidShelfFilter = errors.New("invalid shelf filter")
)

// ReadingStatus tells how far the user has read a book, as the library's
// status filter shows it.
type ReadingStatus string

const (
	StatusUnread   ReadingStatus = "unread"
	StatusReading  ReadingStatus = "reading"
	StatusFinished ReadingStatus = "finished"
)

// StatusOf returns StatusUnread for a book never opened, StatusFinished for
// one read to its last page, and StatusReading otherwise.
func StatusOf(book library.Book) ReadingStatus {
	switch {
	case book.LastOpenedAt == "":
		return StatusUnread
	case book.PageCount > 0 && book.LastPage >= book.PageCount:
		return StatusFinished
	default:
		return StatusReading
	}
}

// ShelfFilter narrows the books List returns. Zero values match every book.
type ShelfFilter struct {
	// CollectionID keeps only the books in this collection.
	CollectionID int64
	Status       ReadingStatus
	// Format is library.BookFormatPDF or library.BookFormatEPUB.
	Format string
}

func (f ShelfFilter) validate() error {
	switch f.Status {
	case "", StatusUnread, StatusReading, StatusFinished:
	default:
		return ErrInvalidShelfFilter
	}
	switch f.Format {
	case "", library.BookFormatPDF, library.BookFormatEPUB:
	default:
		return ErrInvalidShelfFilter
	}
	if f.CollectionID < 0 {
		return ErrInvalidShelfFilter
	}
	return nil
}

func (f ShelfFilter) matches(book library.Book, inCollection map[string]bool) bool {
	if inCollection != nil && !inCollection[book.ID] {
		return false
	}
	if f.Status != "" && StatusOf(book) != f.Status {
		return false
	}
	return f.Format == "" || book.Format == f.Format
}

// headingSeparator joins the levels of a segment's heading path ("Part I > Chapter 1").
const headingSeparator = " > "

// Reader answers read-only questions about the library. Unlike Service it never
// writes, so it works on a store opened with library.OpenReadOnly.
type Reader struct {
	library *library.Store
}

func NewReader(lib *library.Store) *Reader {
	return &Reader{library: lib}
}

// ShelfBook is a library book with how much of its text has been indexed.
type ShelfBook struct {
	library.Book
	IndexedSegments int
	Status          ReadingStatus
}

// Heading is one entry of a table of contents built from segment heading paths.
type Heading struct {
	// Path is the full heading path, such as "Part I > Chapter 1".
	Path  string
	Title string
	// Level starts at 1 for top-level headings.
	Level        int
	FirstSegment int
	LastSegment  int
}

// BookHits is a book and its best matching segments for a library search.
type BookHits struct {
	Book         library.Book
	TotalMatches int
	Segments     []library.SegmentSearchResult
}

// List returns the books that match filter, in the library's order.
func (r *Reader) List(ctx context.Context, filter ShelfFilter) ([]ShelfBook, error) {
	if err := filter.validate(); err != nil {
		return nil, err
	}
	var inCollection map[string]bool
	if filter.CollectionID != 0 {
		collection, err := r.collection(ctx, filter.CollectionID)
		if err != nil {
			return nil, err
		}
		inCollection = make(map[string]bool, len(collection.BookIDs))
		for _, id := range collection.BookIDs {
			inCollection[id] = true
		}
	}
	books, err := r.library.List(ctx)
	if err != nil {
		return nil, err
	}
	shelf := make([]ShelfBook, 0, len(books))
	for _, book := range books {
		if !filter.matches(book, inCollection) {
			continue
		}
		indexed, err := r.library.BookSegmentCount(ctx, book.ID)
		if err != nil {
			return nil, err
		}
		shelf = append(shelf, ShelfBook{Book: book, IndexedSegments: indexed, Status: StatusOf(book)})
	}
	return shelf, nil
}

// Collections returns the user's collections in the order they were made,
// each with its book IDs in the order the books were added.
func (r *Reader) Collections(ctx context.Context) ([]library.Collection, error) {
	return r.library.ListCollections(ctx)
}

func (r *Reader) collection(ctx context.Context, id int64) (library.Collection, error) {
	collections, err := r.library.ListCollections(ctx)
	if err != nil {
		return library.Collection{}, err
	}
	for _, collection := range collections {
		if collection.ID == id {
			return collection, nil
		}
	}
	return library.Collection{}, library.ErrCollectionNotFound
}

func (r *Reader) Book(ctx context.Context, id string) (library.Book, error) {
	return r.library.Get(ctx, id)
}

// LastOpened returns the book the user opened most recently. Its LastPage is
// where they are reading, saved as they turn pages.
func (r *Reader) LastOpened(ctx context.Context) (library.Book, error) {
	books, err := r.library.List(ctx)
	if err != nil {
		return library.Book{}, err
	}
	// List orders opened books first, most recent first.
	if len(books) == 0 || books[0].LastOpenedAt == "" {
		return library.Book{}, ErrNoOpenedBook
	}
	return books[0], nil
}

func (r *Reader) SearchBook(ctx context.Context, bookID, query string, limit int) ([]library.SegmentSearchResult, error) {
	return r.library.SearchBookSegments(ctx, bookID, query, limit)
}

func (r *Reader) SearchLibrary(ctx context.Context, query string, segmentsPerBook, bookLimit int) ([]BookHits, error) {
	hits, err := r.library.SearchLibrarySegments(ctx, query, segmentsPerBook, bookLimit)
	if err != nil {
		return nil, err
	}
	ids := make([]string, len(hits))
	for i, hit := range hits {
		ids[i] = hit.BookID
	}
	books, err := r.library.GetMany(ctx, ids)
	if err != nil {
		return nil, err
	}
	output := make([]BookHits, 0, len(hits))
	for _, hit := range hits {
		book, ok := books[hit.BookID]
		if !ok {
			continue
		}
		output = append(output, BookHits{Book: book, TotalMatches: hit.TotalMatches, Segments: hit.Segments})
	}
	return output, nil
}

// Segments returns the indexed pages (PDF) or sections (EPUB) from first to last, inclusive.
func (r *Reader) Segments(ctx context.Context, bookID string, first, last int) ([]library.BookSegment, error) {
	return r.library.ListBookSegments(ctx, bookID, first, last)
}

// Contents builds a table of contents from the heading paths of the indexed
// segments. Every level of a path becomes a heading spanning the segments under it.
func (r *Reader) Contents(ctx context.Context, bookID string) ([]Heading, error) {
	segments, err := r.library.ListSegmentHeadings(ctx, bookID)
	if err != nil {
		return nil, err
	}
	headings := make([]Heading, 0)
	index := make(map[string]int)
	for _, segment := range segments {
		if segment.HeadingPath == "" {
			continue
		}
		titles := strings.Split(segment.HeadingPath, headingSeparator)
		for level := range titles {
			path := strings.Join(titles[:level+1], headingSeparator)
			if i, ok := index[path]; ok {
				headings[i].LastSegment = segment.Ordinal
				continue
			}
			index[path] = len(headings)
			headings = append(headings, Heading{
				Path:         path,
				Title:        titles[level],
				Level:        level + 1,
				FirstSegment: segment.Ordinal,
				LastSegment:  segment.Ordinal,
			})
		}
	}
	return headings, nil
}

// Chapter returns a heading from Contents and the segments under it, including
// those of its subheadings.
func (r *Reader) Chapter(ctx context.Context, bookID, path string) (Heading, []library.BookSegment, error) {
	path = strings.TrimSpace(path)
	contents, err := r.Contents(ctx, bookID)
	if err != nil {
		return Heading{}, nil, err
	}
	for _, heading := range contents {
		if heading.Path != path {
			continue
		}
		segments, err := r.library.ListBookSegments(ctx, bookID, heading.FirstSegment, heading.LastSegment)
		if err != nil {
			return Heading{}, nil, err
		}
		under := make([]library.BookSegment, 0, len(segments))
		for _, segment := range segments {
			if segment.HeadingPath == path || strings.HasPrefix(segment.HeadingPath, path+headingSeparator) {
				under = append(under, segment)
			}
		}
		return heading, under, nil
	}
	return Heading{}, nil, ErrChapterNotFound
}

func (r *Reader) Highlights(ctx context.Context, bookID string) ([]library.BookHighlight, error) {
	return r.library.ListHighlights(ctx, bookID)
}

func (r *Reader) Bookmarks(ctx context.Context, bookID string) ([]library.BookBookmark, error) {
	return r.library.ListBookmarks(ctx, bookID)
}

// Note is a highlight the user wrote a note on, and the book it is in.
type Note struct {
	Book      library.Book
	Highlight library.BookHighlight
}

// Notes returns up to limit highlights that have a note, newest first: those of
// one book, or of the whole library when bookID is empty.
func (r *Reader) Notes(ctx context.Context, bookID string, limit int) ([]Note, error) {
	saved, err := r.library.ListHighlightNotes(ctx, bookID, limit)
	if err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(saved))
	for _, entry := range saved {
		ids = append(ids, entry.BookID)
	}
	books, err := r.library.GetMany(ctx, ids)
	if err != nil {
		return nil, err
	}
	notes := make([]Note, 0, len(saved))
	for _, entry := range saved {
		book, ok := books[entry.BookID]
		if !ok {
			continue
		}
		notes = append(notes, Note{Book: book, Highlight: entry.BookHighlight})
	}
	return notes, nil
}
