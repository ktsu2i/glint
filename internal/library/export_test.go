package library

import (
	"context"
	"database/sql"

	"github.com/ktsu2i/glint/internal/library/librarydb"
)

const (
	LibraryMatchRowCeiling  = libraryMatchRowCeiling
	MaxBookSearchRunes      = maxBookSearchRunes
	MaxBookSearchTerms      = maxBookSearchTerms
	MaxSegmentHeadingBytes  = maxSegmentHeadingBytes
	MaxSegmentLocationBytes = maxSegmentLocationBytes
	MaxSegmentTextBytes     = maxSegmentTextBytes
	RectTolerance           = rectTolerance
	SearchExcerptRunes      = searchExcerptRunes
	SegmentTextFormNFKC     = segmentTextFormNFKC
	SegmentTextFormSetting  = segmentTextFormSetting
)

var (
	CaseVariants             = caseVariants
	CompactSpaces            = compactSpaces
	EscapeLikeTerm           = escapeLikeTerm
	FoldCase                 = foldCase
	KeyOfBookmark            = keyOfBookmark
	NormalizeBookSearchQuery = normalizeBookSearchQuery
	NormalizeSearchText      = normalizeSearchText
	SearchExcerpt            = searchExcerpt
)

func (store *Store) DB() *sql.DB { return store.db }

func (store *Store) Queries() *librarydb.Queries { return store.queries }

func (store *Store) NormalizeStoredSegmentTexts(ctx context.Context) error {
	return store.normalizeStoredSegmentTexts(ctx)
}

func (rect HighlightRect) Valid() bool { return rect.valid() }

// SealLocations calls the marker methods that seal the location interfaces.
func SealLocations() {
	PDFBookmarkLocation{}.bookmarkLocation()
	EPUBBookmarkLocation{}.bookmarkLocation()
	PDFHighlightLocation{}.highlightLocation()
	EPUBHighlightLocation{}.highlightLocation()
}
