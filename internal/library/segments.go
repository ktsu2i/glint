package library

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/text/unicode/norm"

	"github.com/ktsu2i/glint/internal/library/librarydb"
)

const (
	maxSegmentBatchSize       = 50
	maxSegmentTextBytes       = 4 * 1024 * 1024
	maxSegmentLocationBytes   = 1024
	maxSegmentHeadingBytes    = 4 * 1024
	maxBookSearchRunes        = 200
	maxBookSearchTerms        = 12
	searchExcerptRunes        = 180
	defaultLibrarySearchBooks = 30
	defaultLibrarySearchPages = 3
	libraryMatchRowCeiling    = 5_000
)

const (
	SegmentKindPage    = "page"
	SegmentKindSection = "section"
)

var (
	ErrInvalidSegmentBatch    = errors.New("invalid book segment batch")
	ErrInvalidBookSearchQuery = errors.New("invalid book search query")
	ErrInvalidSegmentRange    = errors.New("invalid book segment range")
)

type BookSegment struct {
	Ordinal     int
	Kind        string
	Location    string
	HeadingPath string
	Text        string
}

func SpineLocation(index int) string {
	return "spine:" + strconv.Itoa(index)
}

type SegmentSearchResult struct {
	Ordinal     int
	Location    string
	HeadingPath string
	Excerpt     string
	MatchCount  int
}

type LibrarySearchHit struct {
	BookID       string
	TotalMatches int
	Segments     []SegmentSearchResult
}

type segmentMatch struct {
	BookID      string
	Ordinal     int
	Location    string
	HeadingPath string
	Text        string
}

func (store *Store) SaveBookSegments(
	ctx context.Context,
	bookID string,
	segments []BookSegment,
	total int,
	now time.Time,
) (int, error) {
	bookID = strings.TrimSpace(bookID)
	if bookID == "" || total < 1 || len(segments) == 0 || len(segments) > maxSegmentBatchSize {
		return 0, ErrInvalidSegmentBatch
	}
	seen := make(map[int]struct{}, len(segments))
	timestamp := now.UTC().Format(time.RFC3339Nano)
	params := make([]librarydb.UpsertBookSegmentParams, 0, len(segments))
	for _, segment := range segments {
		segment.Text = normalizeSearchText(segment.Text)
		if !validSegment(segment, total) {
			return 0, ErrInvalidSegmentBatch
		}
		if _, duplicate := seen[segment.Ordinal]; duplicate {
			return 0, ErrInvalidSegmentBatch
		}
		seen[segment.Ordinal] = struct{}{}
		params = append(params, librarydb.UpsertBookSegmentParams{
			BookID:      bookID,
			Ordinal:     int64(segment.Ordinal),
			Kind:        segment.Kind,
			Location:    segment.Location,
			HeadingPath: strings.TrimSpace(segment.HeadingPath),
			Text:        segment.Text,
			UpdatedAt:   timestamp,
		})
	}

	err := store.inTx(ctx, func(queries *librarydb.Queries) error {
		affected, err := queries.UpdateBookPageCount(ctx, librarydb.UpdateBookPageCountParams{
			PageCount: int64(total),
			UpdatedAt: timestamp,
			ID:        bookID,
		})
		if err := requireChanged(affected, err, "update indexed book segment count"); err != nil {
			return err
		}
		for _, param := range params {
			if err := queries.UpsertBookSegment(ctx, param); err != nil {
				return fmt.Errorf("save book segments: %w", err)
			}
		}
		return nil
	})
	if err != nil {
		return 0, err
	}
	return store.BookSegmentCount(ctx, bookID)
}

func (store *Store) FirstMissingOrdinal(ctx context.Context, bookID string) (int, error) {
	next, err := store.queries.FirstMissingOrdinal(ctx, bookID)
	if err != nil {
		return 0, fmt.Errorf("find first missing segment: %w", err)
	}
	return int(next), nil
}

func validSegment(segment BookSegment, total int) bool {
	if segment.Ordinal < 1 || segment.Ordinal > total {
		return false
	}
	if segment.Kind != SegmentKindPage && segment.Kind != SegmentKindSection {
		return false
	}
	if segment.Location == "" || len(segment.Location) > maxSegmentLocationBytes {
		return false
	}
	return len(segment.HeadingPath) <= maxSegmentHeadingBytes && len(segment.Text) <= maxSegmentTextBytes
}

func (store *Store) BookSegmentCount(ctx context.Context, bookID string) (int, error) {
	count, err := store.queries.CountBookSegments(ctx, bookID)
	if err != nil {
		return 0, fmt.Errorf("count book segments: %w", err)
	}
	return int(count), nil
}

func (store *Store) SearchBookSegments(
	ctx context.Context,
	bookID, query string,
	limit int,
) ([]SegmentSearchResult, error) {
	if _, err := store.Get(ctx, bookID); err != nil {
		return nil, err
	}
	phrase, terms, err := normalizeBookSearchQuery(query)
	if err != nil {
		return nil, err
	}
	if limit < 1 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}

	records, err := store.matchingSegments(ctx, bookID, terms, 0)
	if err != nil {
		return nil, fmt.Errorf("search book segments: %w", err)
	}

	ranked := rankSegmentMatches(records, phrase, terms)
	sort.SliceStable(ranked, func(i, j int) bool {
		if ranked[i].score != ranked[j].score {
			return ranked[i].score > ranked[j].score
		}
		return ranked[i].Ordinal < ranked[j].Ordinal
	})
	if len(ranked) > limit {
		ranked = ranked[:limit]
	}
	results := make([]SegmentSearchResult, len(ranked))
	for i := range ranked {
		results[i] = ranked[i].result()
	}
	return results, nil
}

func (store *Store) SearchLibrarySegments(
	ctx context.Context,
	query string,
	segmentsPerBook, bookLimit int,
) ([]LibrarySearchHit, error) {
	phrase, terms, err := normalizeBookSearchQuery(query)
	if err != nil {
		return nil, err
	}
	if segmentsPerBook < 1 {
		segmentsPerBook = defaultLibrarySearchPages
	}
	if segmentsPerBook > 20 {
		segmentsPerBook = 20
	}
	if bookLimit < 1 {
		bookLimit = defaultLibrarySearchBooks
	}
	if bookLimit > 200 {
		bookLimit = 200
	}

	records, err := store.matchingSegments(ctx, "", terms, libraryMatchRowCeiling)
	if err != nil {
		return nil, fmt.Errorf("search library segments: %w", err)
	}

	grouped := make(map[string][]segmentMatch)
	bookOrder := make([]string, 0)
	for _, record := range records {
		if _, seen := grouped[record.BookID]; !seen {
			bookOrder = append(bookOrder, record.BookID)
		}
		grouped[record.BookID] = append(grouped[record.BookID], record)
	}

	type rankedHit struct {
		bookID       string
		totalMatches int
		top          []rankedSegmentResult
		score        int
	}
	hits := make([]rankedHit, 0, len(bookOrder))
	for _, bookID := range bookOrder {
		ranked := rankSegmentMatches(grouped[bookID], phrase, terms)
		if len(ranked) == 0 {
			continue
		}
		sort.SliceStable(ranked, func(i, j int) bool {
			if ranked[i].score != ranked[j].score {
				return ranked[i].score > ranked[j].score
			}
			return ranked[i].Ordinal < ranked[j].Ordinal
		})
		bookScore := 0
		totalMatches := 0
		for _, segment := range ranked {
			bookScore += segment.score
			totalMatches += segment.MatchCount
		}
		if len(ranked) > segmentsPerBook {
			ranked = ranked[:segmentsPerBook]
		}
		hits = append(hits, rankedHit{
			bookID:       bookID,
			totalMatches: totalMatches,
			top:          ranked,
			score:        bookScore,
		})
	}
	sort.SliceStable(hits, func(i, j int) bool {
		if hits[i].score != hits[j].score {
			return hits[i].score > hits[j].score
		}
		if hits[i].totalMatches != hits[j].totalMatches {
			return hits[i].totalMatches > hits[j].totalMatches
		}
		return hits[i].bookID < hits[j].bookID
	})
	if len(hits) > bookLimit {
		hits = hits[:bookLimit]
	}
	results := make([]LibrarySearchHit, len(hits))
	for i, hit := range hits {
		segments := make([]SegmentSearchResult, len(hit.top))
		for j := range hit.top {
			segments[j] = hit.top[j].result()
		}
		results[i] = LibrarySearchHit{BookID: hit.bookID, TotalMatches: hit.totalMatches, Segments: segments}
	}
	return results, nil
}

func (store *Store) matchingSegments(ctx context.Context, bookID string, terms []string, limit int) ([]segmentMatch, error) {
	query, args := matchingSegmentsQuery(bookID, terms, limit)
	rows, err := store.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }()
	var matches []segmentMatch
	for rows.Next() {
		var match segmentMatch
		if err := rows.Scan(&match.BookID, &match.Ordinal, &match.Location, &match.HeadingPath, &match.Text); err != nil {
			return nil, err
		}
		matches = append(matches, match)
	}
	return matches, rows.Err()
}

// matchingSegmentsQuery stays hand-written because the number of LIKE conditions depends on the query.
func matchingSegmentsQuery(bookID string, terms []string, limit int) (string, []any) {
	match := ftsMatchExpression(terms)
	if match != "" && bookID == "" && limit > 0 && !hasShortTerm(terms) {
		// Rank in the FTS index alone and read the text of the top rows only:
		// joining first would read and sort the text of every match.
		return `SELECT ` + segmentSearchColumns + `
          FROM (SELECT f.rowid AS id, f.rank AS rank
                  FROM book_segments_fts f
                 WHERE book_segments_fts MATCH ?
                 ORDER BY f.rank
                 LIMIT ?) m
          JOIN book_segments s ON s.id = m.id
         ORDER BY m.rank, s.book_id, s.ordinal`, []any{match, limit}
	}
	var query strings.Builder
	var args []any
	if match != "" {
		query.WriteString(`SELECT ` + segmentSearchColumns + `
          FROM book_segments_fts
          JOIN book_segments s ON s.id = book_segments_fts.rowid
         WHERE book_segments_fts MATCH ?`)
		args = append(args, match)
		if bookID != "" {
			// FTS5 skips postings outside a rowid range, so bounding the match by the
			// book's segment IDs avoids matching across the whole library first.
			query.WriteString(`
           AND book_segments_fts.rowid
               BETWEEN (SELECT min(b.id) FROM book_segments b WHERE b.book_id = ?)
                   AND (SELECT max(b.id) FROM book_segments b WHERE b.book_id = ?)`)
			args = append(args, bookID, bookID)
		}
	} else {
		query.WriteString(`SELECT ` + segmentSearchColumns + `
          FROM book_segments s
         WHERE 1 = 1`)
	}
	if bookID != "" {
		query.WriteString(" AND s.book_id = ?")
		args = append(args, bookID)
	}
	for _, term := range terms {
		if utf8.RuneCountInString(term) >= trigramLength {
			continue
		}
		// LIKE only folds ASCII case, so every non-ASCII case form of a short term gets its own pattern.
		variants := caseVariants(term)
		query.WriteString(" AND (")
		for i, variant := range variants {
			if i > 0 {
				query.WriteString(" OR ")
			}
			query.WriteString(`s.text LIKE ? ESCAPE '\'`)
			args = append(args, "%"+escapeLikeTerm(variant)+"%")
		}
		query.WriteString(")")
	}
	// Without a limit every match is returned and the caller ranks them, so
	// skip bm25: it scans every posting of the terms in the whole library again.
	if match != "" && limit > 0 {
		query.WriteString(" ORDER BY bm25(book_segments_fts), s.book_id, s.ordinal")
	} else {
		query.WriteString(" ORDER BY s.book_id, s.ordinal")
	}
	if limit > 0 {
		query.WriteString(" LIMIT ?")
		args = append(args, limit)
	}
	return query.String(), args
}

const trigramLength = 3

func hasShortTerm(terms []string) bool {
	return slices.ContainsFunc(terms, func(term string) bool {
		return utf8.RuneCountInString(term) < trigramLength
	})
}

const segmentSearchColumns = "s.book_id, s.ordinal, s.location, s.heading_path, s.text"

func ftsMatchExpression(terms []string) string {
	quoted := make([]string, 0, len(terms))
	for _, term := range terms {
		if utf8.RuneCountInString(term) < trigramLength {
			continue
		}
		quoted = append(quoted, `"`+strings.ReplaceAll(term, `"`, `""`)+`"`)
	}
	return strings.Join(quoted, " AND ")
}

// rankedSegmentResult holds what its excerpt is cut from, so that only the
// segments a search returns pay for building one.
type rankedSegmentResult struct {
	SegmentSearchResult
	score      int
	compact    string
	firstMatch int
}

func (r rankedSegmentResult) result() SegmentSearchResult {
	result := r.SegmentSearchResult
	result.Excerpt = searchExcerpt(r.compact, r.firstMatch)
	return result
}

func rankSegmentMatches(records []segmentMatch, phrase string, terms []string) []rankedSegmentResult {
	ranked := make([]rankedSegmentResult, 0, len(records))
	for _, record := range records {
		compact := compactSpaces(record.Text)
		folded := foldCase(compact)
		firstMatch := -1
		matchCount := 0
		allTermsMatch := true
		for _, term := range terms {
			index := strings.Index(folded, term)
			if index < 0 {
				allTermsMatch = false
				break
			}
			if firstMatch < 0 || index < firstMatch {
				firstMatch = index
			}
			matchCount += strings.Count(folded, term)
		}
		if !allTermsMatch {
			continue
		}
		phraseMatches := strings.Count(folded, phrase)
		score := matchCount + phraseMatches*4
		if phraseMatches > 0 {
			firstMatch = strings.Index(folded, phrase)
		}
		ranked = append(ranked, rankedSegmentResult{
			Ordinal:     record.Ordinal,
			Location:    record.Location,
			HeadingPath: record.HeadingPath,
			MatchCount:  matchCount,
			score:       score,
			compact:     compact,
			firstMatch:  firstMatch,
		})
	}
	return ranked
}

// compactSpaces is strings.Join(strings.Fields(text), " "), returning text
// itself when it is already compact, as stored segment text usually is.
func compactSpaces(text string) string {
	previousSpace := true
	for _, r := range text {
		space := unicode.IsSpace(r)
		if space && (previousSpace || r != ' ') {
			return strings.Join(strings.Fields(text), " ")
		}
		previousSpace = space
	}
	if previousSpace && text != "" {
		return strings.Join(strings.Fields(text), " ")
	}
	return text
}

func normalizeBookSearchQuery(query string) (string, []string, error) {
	// SQLite ends an FTS5 query string at NUL, so a NUL separates terms like a space does.
	query = strings.ReplaceAll(query, "\x00", " ")
	phrase := foldCase(strings.Join(strings.Fields(norm.NFKC.String(query)), " "))
	if phrase == "" || utf8.RuneCountInString(phrase) > maxBookSearchRunes {
		return "", nil, ErrInvalidBookSearchQuery
	}
	terms := strings.Fields(phrase)
	if len(terms) > maxBookSearchTerms {
		return "", nil, ErrInvalidBookSearchQuery
	}
	return phrase, terms, nil
}

func normalizeSearchText(text string) string {
	return strings.TrimSpace(norm.NFKC.String(text))
}

func foldCase(text string) string {
	return strings.Map(foldRune, text)
}

func foldRune(r rune) rune {
	if r < utf8.RuneSelf {
		if 'a' <= r && r <= 'z' {
			return r - 'a' + 'A'
		}
		return r
	}
	smallest := r
	for f := unicode.SimpleFold(r); f != r; f = unicode.SimpleFold(f) {
		smallest = min(smallest, f)
	}
	return smallest
}

func caseVariants(term string) []string {
	variants := []string{""}
	for _, r := range term {
		forms := []rune{r}
		if r >= utf8.RuneSelf {
			for f := unicode.SimpleFold(r); f != r; f = unicode.SimpleFold(f) {
				forms = append(forms, f)
			}
		}
		next := make([]string, 0, len(variants)*len(forms))
		for _, prefix := range variants {
			for _, form := range forms {
				next = append(next, prefix+string(form))
			}
		}
		variants = next
	}
	return variants
}

func (store *Store) normalizeStoredSegmentTexts(ctx context.Context) error {
	done, err := store.Setting(ctx, segmentTextFormSetting)
	if err != nil {
		return err
	}
	if done == segmentTextFormNFKC {
		return nil
	}
	var afterID int64
	for {
		rows, err := store.queries.ListSegmentTextsAfter(ctx, librarydb.ListSegmentTextsAfterParams{
			AfterID:   afterID,
			BatchSize: segmentNormalizationBatch,
		})
		if err != nil {
			return fmt.Errorf("list segment texts: %w", err)
		}
		if len(rows) == 0 {
			break
		}
		err = store.inTx(ctx, func(queries *librarydb.Queries) error {
			for _, row := range rows {
				normalized := normalizeSearchText(row.Text)
				if normalized == row.Text {
					continue
				}
				if err := queries.UpdateSegmentText(ctx, librarydb.UpdateSegmentTextParams{Text: normalized, ID: row.ID}); err != nil {
					return fmt.Errorf("normalize segment text: %w", err)
				}
			}
			return nil
		})
		if err != nil {
			return err
		}
		afterID = rows[len(rows)-1].ID
	}
	return store.SaveSetting(ctx, segmentTextFormSetting, segmentTextFormNFKC)
}

const (
	segmentTextFormSetting    = "segment_text_form"
	segmentTextFormNFKC       = "nfkc"
	segmentNormalizationBatch = 200
)

func escapeLikeTerm(term string) string {
	replacer := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return replacer.Replace(term)
}

func searchExcerpt(text string, matchByteIndex int) string {
	characters := []rune(text)
	if len(characters) <= searchExcerptRunes {
		return text
	}
	matchRuneIndex := 0
	if matchByteIndex > 0 && matchByteIndex <= len(text) {
		matchRuneIndex = utf8.RuneCountInString(text[:matchByteIndex])
	}
	start := max(matchRuneIndex-55, 0)
	end := start + searchExcerptRunes
	if end > len(characters) {
		end = len(characters)
		start = max(0, end-searchExcerptRunes)
	}
	excerpt := string(characters[start:end])
	if start > 0 {
		excerpt = "…" + excerpt
	}
	if end < len(characters) {
		excerpt += "…"
	}
	return excerpt
}

// SegmentHeading is the heading path a segment was indexed under.
type SegmentHeading struct {
	Ordinal     int
	HeadingPath string
}

// ListBookSegments returns the indexed segments of a book from first to last,
// inclusive. Segments that have not been indexed yet are left out.
func (store *Store) ListBookSegments(ctx context.Context, bookID string, first, last int) ([]BookSegment, error) {
	if first < 1 || last < first {
		return nil, ErrInvalidSegmentRange
	}
	if _, err := store.Get(ctx, bookID); err != nil {
		return nil, err
	}
	rows, err := store.queries.ListBookSegmentRange(ctx, librarydb.ListBookSegmentRangeParams{
		BookID:       bookID,
		FirstOrdinal: int64(first),
		LastOrdinal:  int64(last),
	})
	if err != nil {
		return nil, fmt.Errorf("list book segments: %w", err)
	}
	segments := make([]BookSegment, len(rows))
	for i, row := range rows {
		segments[i] = BookSegment{
			Ordinal:     int(row.Ordinal),
			Kind:        row.Kind,
			Location:    row.Location,
			HeadingPath: row.HeadingPath,
			Text:        row.Text,
		}
	}
	return segments, nil
}

// ListSegmentHeadings returns the heading path of every indexed segment of a book in order.
func (store *Store) ListSegmentHeadings(ctx context.Context, bookID string) ([]SegmentHeading, error) {
	if _, err := store.Get(ctx, bookID); err != nil {
		return nil, err
	}
	rows, err := store.queries.ListBookSegmentHeadings(ctx, bookID)
	if err != nil {
		return nil, fmt.Errorf("list segment headings: %w", err)
	}
	headings := make([]SegmentHeading, len(rows))
	for i, row := range rows {
		headings[i] = SegmentHeading{Ordinal: int(row.Ordinal), HeadingPath: row.HeadingPath}
	}
	return headings, nil
}
