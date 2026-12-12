package library_test

import (
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

func TestStoreKeepsCollectionsAndTheirBooks(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	now := time.Date(2026, 12, 12, 9, 0, 0, 0, time.UTC)
	store, err := openStore(path)
	require.NoError(t, err)
	first, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)
	second, err := store.Import(t.Context(), "book-2", "/tmp/Novel.epub", "hash-2", "epub", 10, now)
	require.NoError(t, err)

	work, err := store.CreateCollection(t.Context(), "  Work  ", now)
	require.NoError(t, err)
	assert.Equal(t, "Work", work.Name)
	assert.Empty(t, work.BookIDs)
	later, err := store.CreateCollection(t.Context(), "Later", now.Add(time.Minute))
	require.NoError(t, err)

	require.NoError(t, store.AddBookToCollection(t.Context(), work.ID, second.ID, now))
	require.NoError(t, store.AddBookToCollection(t.Context(), work.ID, first.ID, now.Add(time.Second)))
	require.NoError(t, store.AddBookToCollection(t.Context(), work.ID, second.ID, now.Add(time.Hour)), "adding twice changes nothing")
	require.NoError(t, store.AddBookToCollection(t.Context(), later.ID, first.ID, now))
	require.NoError(t, store.RenameCollection(t.Context(), later.ID, "Read later", now))
	require.NoError(t, store.Close())

	store, err = openStore(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	collections, err := store.ListCollections(t.Context())
	require.NoError(t, err)
	assert.Equal(t, []library.Collection{
		{ID: work.ID, Name: "Work", BookIDs: []string{second.ID, first.ID}},
		{ID: later.ID, Name: "Read later", BookIDs: []string{first.ID}},
	}, collections)

	require.NoError(t, store.RemoveBookFromCollection(t.Context(), work.ID, second.ID))
	require.NoError(t, store.RemoveBookFromCollection(t.Context(), work.ID, second.ID), "removal is idempotent")
	require.NoError(t, store.Remove(t.Context(), first.ID))
	require.NoError(t, store.DeleteCollection(t.Context(), later.ID))

	collections, err = store.ListCollections(t.Context())
	require.NoError(t, err)
	assert.Equal(t, []library.Collection{{ID: work.ID, Name: "Work", BookIDs: []string{}}}, collections)
	_, err = store.Get(t.Context(), second.ID)
	require.NoError(t, err, "taking a book out of a collection keeps it in the library")
	got, err := store.GetCollection(t.Context(), work.ID)
	require.NoError(t, err)
	assert.Equal(t, "Work", got.Name)
}

func TestStoreValidatesCollections(t *testing.T) {
	store, err := openStore(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	now := time.Now()
	book, err := store.Import(t.Context(), "book-1", "/tmp/Guide.pdf", "hash-1", "pdf", 10, now)
	require.NoError(t, err)

	for _, name := range []string{"", "   ", strings.Repeat("あ", library.MaxCollectionNameLength+1)} {
		_, err = store.CreateCollection(t.Context(), name, now)
		require.ErrorIs(t, err, library.ErrInvalidCollectionName, name)
	}
	_, err = store.CreateCollection(t.Context(), strings.Repeat("あ", library.MaxCollectionNameLength), now)
	require.NoError(t, err)

	work, err := store.CreateCollection(t.Context(), "Work", now)
	require.NoError(t, err)
	_, err = store.CreateCollection(t.Context(), "work", now)
	require.ErrorIs(t, err, library.ErrCollectionNameTaken)
	other, err := store.CreateCollection(t.Context(), "Other", now)
	require.NoError(t, err)
	require.ErrorIs(t, store.RenameCollection(t.Context(), other.ID, "WORK", now), library.ErrCollectionNameTaken)
	require.NoError(t, store.RenameCollection(t.Context(), work.ID, "WORK", now), "a collection can change the case of its own name")
	require.ErrorIs(t, store.RenameCollection(t.Context(), work.ID, " ", now), library.ErrInvalidCollectionName)

	const missing = int64(9999)
	require.ErrorIs(t, store.RenameCollection(t.Context(), missing, "Name", now), library.ErrCollectionNotFound)
	require.ErrorIs(t, store.DeleteCollection(t.Context(), missing), library.ErrCollectionNotFound)
	_, err = store.GetCollection(t.Context(), missing)
	require.ErrorIs(t, err, library.ErrCollectionNotFound)
	require.ErrorIs(t, store.AddBookToCollection(t.Context(), missing, book.ID, now), library.ErrCollectionNotFound)
	require.ErrorIs(t, store.RemoveBookFromCollection(t.Context(), missing, book.ID), library.ErrCollectionNotFound)
	require.ErrorIs(t, store.AddBookToCollection(t.Context(), work.ID, "missing", now), library.ErrBookNotFound)
	require.ErrorIs(t, store.RemoveBookFromCollection(t.Context(), work.ID, "missing"), library.ErrBookNotFound)
}

func TestStoreReportsCollectionFailures(t *testing.T) {
	store, err := openStore(":memory:")
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	ctx := t.Context()
	now := time.Now()
	book, err := store.Import(ctx, "book", "/tmp/Guide.pdf", "hash", library.BookFormatPDF, 10, now)
	require.NoError(t, err)
	work, err := store.CreateCollection(ctx, "Work", now)
	require.NoError(t, err)
	require.NoError(t, store.AddBookToCollection(ctx, work.ID, book.ID, now))

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_collection BEFORE INSERT ON collections
		BEGIN SELECT RAISE(ABORT, 'collection unavailable'); END`)
	_, err = store.CreateCollection(ctx, "Later", now)
	assert.ErrorContains(t, err, "create collection")

	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_member BEFORE INSERT ON collection_books
		BEGIN SELECT RAISE(ABORT, 'member unavailable'); END`)
	assert.ErrorContains(t, store.AddBookToCollection(ctx, work.ID, book.ID, now), "add book to collection")
	execSQL(t, store.DB(), `CREATE TEMP TRIGGER reject_member_delete BEFORE DELETE ON collection_books
		BEGIN SELECT RAISE(ABORT, 'member unavailable'); END`)
	assert.ErrorContains(t, store.RemoveBookFromCollection(ctx, work.ID, book.ID), "remove book from collection")

	// A temporary table shadows the real one, so queries on it fail.
	execSQL(t, store.DB(), `CREATE TEMP TABLE collection_books (unrelated INTEGER)`)
	_, err = store.ListCollections(ctx)
	assert.ErrorContains(t, err, "list collection books")
	execSQL(t, store.DB(), `DROP TABLE temp.collection_books`)

	execSQL(t, store.DB(), `CREATE TEMP TABLE collections (unrelated INTEGER)`)
	_, err = store.CreateCollection(ctx, "Later", now)
	assert.ErrorContains(t, err, "find collection by name")
	assert.ErrorContains(t, store.AddBookToCollection(ctx, work.ID, book.ID, now), "get collection")
}
