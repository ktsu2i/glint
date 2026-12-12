package library_test

import (
	"math"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

func sampleHighlight(page int) library.NewHighlight {
	return library.NewHighlight{
		Location: library.PDFHighlightLocation{
			Page:  page,
			Rects: []library.HighlightRect{{X: 0.1, Y: 0.2, Width: 0.5, Height: 0.02}},
		},
		PageCount: 20,
		Color:     "yellow",
		Text:      "  a highlighted sentence  ",
	}
}

func withPDF(h *library.NewHighlight, mutate func(*library.PDFHighlightLocation)) {
	location, _ := h.Location.(library.PDFHighlightLocation)
	location.Rects = append([]library.HighlightRect(nil), location.Rects...)
	mutate(&location)
	h.Location = location
}

func TestStorePersistsHighlightsInPageOrderAndDeletesThem(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	now := time.Date(2026, 11, 25, 9, 0, 0, 0, time.UTC)
	store, err := openStore(path)
	require.NoError(t, err)
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	later, err := store.SaveHighlight(t.Context(), book.ID, sampleHighlight(7), now)
	require.NoError(t, err)
	assert.Equal(t, "a highlighted sentence", later.Text, "surrounding whitespace is trimmed")
	green := sampleHighlight(3)
	green.Color = "green"
	withPDF(&green, func(l *library.PDFHighlightLocation) {
		l.Rects = append(l.Rects, library.HighlightRect{X: 0.1, Y: 0.23, Width: 0.3, Height: 0.02})
	})
	earlier, err := store.SaveHighlight(t.Context(), book.ID, green, now.Add(time.Minute))
	require.NoError(t, err)
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	highlights, err := store.ListHighlights(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, highlights, 2)
	assert.Equal(t, earlier, highlights[0])
	assert.Equal(t, later, highlights[1])

	require.NoError(t, store.DeleteHighlight(t.Context(), book.ID, later.ID))
	require.NoError(t, store.DeleteHighlight(t.Context(), book.ID, later.ID), "deletion is idempotent")
	highlights, err = store.ListHighlights(t.Context(), book.ID)
	require.NoError(t, err)
	require.Len(t, highlights, 1)
	assert.Equal(t, earlier.ID, highlights[0].ID)
}

func TestStoreValidatesHighlights(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	invalid := map[string]func(*library.NewHighlight){
		"no location":   func(h *library.NewHighlight) { h.Location = nil },
		"page zero":     func(h *library.NewHighlight) { withPDF(h, func(l *library.PDFHighlightLocation) { l.Page = 0 }) },
		"page past end": func(h *library.NewHighlight) { withPDF(h, func(l *library.PDFHighlightLocation) { l.Page = 21 }) },
		"unknown color": func(h *library.NewHighlight) { h.Color = "red" },
		"blank text":    func(h *library.NewHighlight) { h.Text = "   " },
		"text too long": func(h *library.NewHighlight) { h.Text = strings.Repeat("あ", library.MaxHighlightTextRunes+1) },
		"no rects":      func(h *library.NewHighlight) { withPDF(h, func(l *library.PDFHighlightLocation) { l.Rects = nil }) },
		"zero width": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) { l.Rects[0].Width = 0 })
		},
		"outside the page": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) { l.Rects[0].X = 0.9 })
		},
		"not a number": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) { l.Rects[0].Y = math.NaN() })
		},
		"not a cfi": func(h *library.NewHighlight) {
			h.Location = library.EPUBHighlightLocation{Section: 2, CFI: "/6/4!/4/2"}
		},
		"cfi too long": func(h *library.NewHighlight) {
			h.Location = library.EPUBHighlightLocation{Section: 2, CFI: "epubcfi(" + strings.Repeat("/2", library.MaxHighlightCFIBytes) + ")"}
		},
	}
	for name, mutate := range invalid {
		t.Run(name, func(t *testing.T) {
			input := sampleHighlight(2)
			mutate(&input)
			_, err := store.SaveHighlight(t.Context(), book.ID, input, now)
			assert.ErrorIs(t, err, library.ErrInvalidHighlight)
		})
	}

	_, err = store.SaveHighlight(t.Context(), "missing", sampleHighlight(1), now)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	_, err = store.ListHighlights(t.Context(), "missing")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
	assert.ErrorIs(t, store.DeleteHighlight(t.Context(), book.ID, 0), library.ErrInvalidHighlight)
}

func TestStoreAcceptsHighlightsAtTheirLimits(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	tolerance := library.RectTolerance

	valid := map[string]func(*library.NewHighlight){
		"only page of a one-page book": func(h *library.NewHighlight) {
			h.PageCount = 1
			withPDF(h, func(l *library.PDFHighlightLocation) { l.Page = 1 })
		},
		"last page": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) { l.Page = h.PageCount })
		},
		"longest text": func(h *library.NewHighlight) {
			h.Text = strings.Repeat("あ", library.MaxHighlightTextRunes)
		},
		"most rects": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) {
				l.Rects = slices.Repeat(l.Rects[:1], library.MaxHighlightRects)
			})
		},
		"rect at the top left tolerance": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) {
				l.Rects[0] = library.HighlightRect{X: -tolerance, Y: -tolerance, Width: 0.5, Height: 0.5}
			})
		},
		"rect at the bottom right tolerance": func(h *library.NewHighlight) {
			withPDF(h, func(l *library.PDFHighlightLocation) {
				l.Rects[0] = library.HighlightRect{X: 0, Y: 0, Width: 1 + tolerance, Height: 1 + tolerance}
			})
		},
		"longest cfi": func(h *library.NewHighlight) {
			cfi := "epubcfi(" + strings.Repeat("2", library.MaxHighlightCFIBytes-len("epubcfi()")) + ")"
			h.Location = library.EPUBHighlightLocation{Section: 2, CFI: cfi}
		},
	}
	for name, mutate := range valid {
		t.Run(name, func(t *testing.T) {
			input := sampleHighlight(2)
			mutate(&input)
			_, err := store.SaveHighlight(t.Context(), book.ID, input, now)
			assert.NoError(t, err)
		})
	}
}

func TestStoreDeletesHighlightsOnlyFromTheirBook(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	first, err := store.Import(t.Context(), "book-1", "/tmp/A.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	second, err := store.Import(t.Context(), "book-2", "/tmp/B.pdf", "hash-2", "pdf", 10, now)
	require.NoError(t, err)
	saved, err := store.SaveHighlight(t.Context(), first.ID, sampleHighlight(1), now)
	require.NoError(t, err)

	require.NoError(t, store.DeleteHighlight(t.Context(), second.ID, saved.ID))
	highlights, err := store.ListHighlights(t.Context(), first.ID)
	require.NoError(t, err)
	assert.Len(t, highlights, 1)

	require.NoError(t, store.Remove(t.Context(), first.ID))
	_, err = store.ListHighlights(t.Context(), first.ID)
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestStoreChangesHighlightColor(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	first, err := store.Import(t.Context(), "book-1", "/tmp/A.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	second, err := store.Import(t.Context(), "book-2", "/tmp/B.pdf", "hash-2", "pdf", 10, now)
	require.NoError(t, err)
	saved, err := store.SaveHighlight(t.Context(), first.ID, sampleHighlight(2), now)
	require.NoError(t, err)

	updated, err := store.UpdateHighlightColor(t.Context(), first.ID, saved.ID, "purple")
	require.NoError(t, err)
	saved.Color = "purple"
	assert.Equal(t, saved, updated)
	highlights, err := store.ListHighlights(t.Context(), first.ID)
	require.NoError(t, err)
	assert.Equal(t, []library.BookHighlight{saved}, highlights)

	_, err = store.UpdateHighlightColor(t.Context(), first.ID, saved.ID, "blue")
	assert.ErrorIs(t, err, library.ErrInvalidHighlight)
	_, err = store.UpdateHighlightColor(t.Context(), second.ID, saved.ID, "green")
	assert.ErrorIs(t, err, library.ErrHighlightNotFound, "a highlight is changed only through its own book")
	_, err = store.UpdateHighlightColor(t.Context(), "missing", saved.ID, "green")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestStoreChangesHighlightNote(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	first, err := store.Import(t.Context(), "book-1", "/tmp/A.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	second, err := store.Import(t.Context(), "book-2", "/tmp/B.pdf", "hash-2", "pdf", 10, now)
	require.NoError(t, err)
	saved, err := store.SaveHighlight(t.Context(), first.ID, sampleHighlight(2), now)
	require.NoError(t, err)
	assert.Empty(t, saved.Note, "a new highlight has no note")

	updated, err := store.UpdateHighlightNote(t.Context(), first.ID, saved.ID, "  compare with chapter 3\nlater  ")
	require.NoError(t, err)
	saved.Note = "compare with chapter 3\nlater"
	assert.Equal(t, saved, updated, "the note is trimmed and keeps inner line breaks")
	highlights, err := store.ListHighlights(t.Context(), first.ID)
	require.NoError(t, err)
	assert.Equal(t, []library.BookHighlight{saved}, highlights)

	longest := strings.Repeat("あ", library.MaxHighlightNoteRunes)
	updated, err = store.UpdateHighlightNote(t.Context(), first.ID, saved.ID, longest)
	require.NoError(t, err)
	assert.Equal(t, longest, updated.Note)
	cleared, err := store.UpdateHighlightNote(t.Context(), first.ID, saved.ID, " \n ")
	require.NoError(t, err)
	assert.Empty(t, cleared.Note, "a blank note removes it")

	_, err = store.UpdateHighlightNote(t.Context(), first.ID, saved.ID, longest+"あ")
	assert.ErrorIs(t, err, library.ErrInvalidHighlightNote)
	_, err = store.UpdateHighlightNote(t.Context(), first.ID, saved.ID, "\xff")
	assert.ErrorIs(t, err, library.ErrInvalidHighlightNote)
	_, err = store.UpdateHighlightNote(t.Context(), " ", saved.ID, "note")
	assert.ErrorIs(t, err, library.ErrInvalidHighlight)
	_, err = store.UpdateHighlightNote(t.Context(), first.ID, 0, "note")
	assert.ErrorIs(t, err, library.ErrInvalidHighlight)
	_, err = store.UpdateHighlightNote(t.Context(), second.ID, saved.ID, "note")
	assert.ErrorIs(t, err, library.ErrHighlightNotFound, "a highlight is changed only through its own book")
	_, err = store.UpdateHighlightNote(t.Context(), "missing", saved.ID, "note")
	assert.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestStoreListsHighlightNotesNewestFirst(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	first, err := store.Import(ctx, "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	second, err := store.Import(ctx, "book-2", "/tmp/Notes.pdf", "hash-2", "pdf", 10, now)
	require.NoError(t, err)
	older, err := store.SaveHighlight(ctx, first.ID, sampleHighlight(5), now)
	require.NoError(t, err)
	_, err = store.SaveHighlight(ctx, first.ID, sampleHighlight(2), now)
	require.NoError(t, err)
	newer, err := store.SaveHighlight(ctx, second.ID, sampleHighlight(1), now)
	require.NoError(t, err)
	_, err = store.UpdateHighlightNote(ctx, first.ID, older.ID, "older note")
	require.NoError(t, err)
	_, err = store.UpdateHighlightNote(ctx, second.ID, newer.ID, "newer note")
	require.NoError(t, err)

	notes, err := store.ListHighlightNotes(ctx, "", 10)
	require.NoError(t, err)
	require.Len(t, notes, 2)
	assert.Equal(t, second.ID, notes[0].BookID)
	assert.Equal(t, "newer note", notes[0].Note)
	assert.Equal(t, library.PDFHighlightLocation{Page: 1, Rects: sampleHighlight(1).Location.(library.PDFHighlightLocation).Rects}, notes[0].Location)
	assert.Equal(t, first.ID, notes[1].BookID)
	assert.Equal(t, "older note", notes[1].Note)

	notes, err = store.ListHighlightNotes(ctx, " "+first.ID+" ", 10)
	require.NoError(t, err)
	require.Len(t, notes, 1)
	assert.Equal(t, older.ID, notes[0].ID)

	notes, err = store.ListHighlightNotes(ctx, "", 1)
	require.NoError(t, err)
	require.Len(t, notes, 1)
	assert.Equal(t, newer.ID, notes[0].ID)

	_, err = store.ListHighlightNotes(ctx, "", 0)
	require.ErrorIs(t, err, library.ErrInvalidHighlight)
	_, err = store.ListHighlightNotes(ctx, "missing", 10)
	require.ErrorIs(t, err, library.ErrBookNotFound)
}

func TestStorePersistsEPUBHighlightsByCFI(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	now := time.Date(2026, 11, 25, 9, 0, 0, 0, time.UTC)
	store, err := openStore(path)
	require.NoError(t, err)
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.epub", "hash-1", "epub", 10, now)
	require.NoError(t, err)

	location := library.EPUBHighlightLocation{Section: 2, CFI: "epubcfi(/6/4!/4/2,/1:0,/1:13)"}
	saved, err := store.SaveHighlight(t.Context(), book.ID, library.NewHighlight{
		Location: location, PageCount: 4, Color: "purple", Text: "reflowed text",
	}, now)
	require.NoError(t, err)
	assert.Equal(t, location, saved.Location)
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	highlights, err := store.ListHighlights(t.Context(), book.ID)
	require.NoError(t, err)
	assert.Equal(t, []library.BookHighlight{saved}, highlights)
}

func TestStoreReportsHighlightFailures(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, time.Now())
	require.NoError(t, err)

	_, err = store.ListHighlights(ctx, " ")
	assert.ErrorIs(t, err, library.ErrInvalidHighlight)
	assert.ErrorIs(t, store.DeleteHighlight(ctx, "missing", 1), library.ErrBookNotFound)

	execSQL(t, store.DB(), `INSERT INTO book_highlights (id, book_id, page_number, color, text, rects, created_at)
		VALUES (1, 'book', 1, 'yellow', 'selected', 'invalid JSON', 'now')`)
	_, err = store.ListHighlights(ctx, book.ID)
	assert.ErrorContains(t, err, "decode highlight 1 rects")
	execSQL(t, store.DB(), "UPDATE book_highlights SET note = 'note' WHERE id = 1")
	_, err = store.ListHighlightNotes(ctx, "", 10)
	assert.ErrorContains(t, err, "decode highlight 1 rects")
	execSQL(t, store.DB(), `CREATE TEMP TRIGGER discard_updated_highlight AFTER UPDATE ON book_highlights
		BEGIN DELETE FROM book_highlights WHERE id = NEW.id; END`)
	_, err = store.UpdateHighlightColor(ctx, book.ID, 1, "green")
	assert.ErrorContains(t, err, "read updated highlight")
	execSQL(t, store.DB(), `INSERT INTO book_highlights (id, book_id, page_number, color, text, rects, created_at)
		VALUES (1, 'book', 1, 'yellow', 'selected', 'invalid JSON', 'now')`)
	_, err = store.UpdateHighlightNote(ctx, book.ID, 1, "note")
	assert.ErrorContains(t, err, "read updated highlight")
	execSQL(t, store.DB(), "DROP TABLE book_highlights")
	_, err = store.ListHighlights(ctx, book.ID)
	assert.ErrorContains(t, err, "list highlights")
	_, err = store.ListHighlightNotes(ctx, "", 10)
	assert.ErrorContains(t, err, "list highlight notes")
	_, err = store.UpdateHighlightColor(ctx, book.ID, 1, "green")
	assert.ErrorContains(t, err, "update highlight color")
	_, err = store.UpdateHighlightNote(ctx, book.ID, 1, "note")
	assert.ErrorContains(t, err, "update highlight note")
	assert.ErrorContains(t, store.DeleteHighlight(ctx, book.ID, 1), "delete highlight")
}
