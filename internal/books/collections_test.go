package books_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/library"
)

func TestServiceGroupsBooksInCollections(t *testing.T) {
	h := newHarness(t)
	ctx := t.Context()
	book := h.importBook(h.writePDF("Guide.pdf", "%PDF-1.7\nguide"))

	work, err := h.service.CreateCollection(ctx, "Work")
	require.NoError(t, err)
	require.NoError(t, h.service.AddBookToCollection(ctx, work.ID, book.Book.ID))
	require.NoError(t, h.service.RenameCollection(ctx, work.ID, "Projects"))

	collections, err := h.service.ListCollections(ctx)
	require.NoError(t, err)
	assert.Equal(t, []library.Collection{{ID: work.ID, Name: "Projects", BookIDs: []string{book.Book.ID}}}, collections)
	got, err := h.service.GetCollection(ctx, work.ID)
	require.NoError(t, err)
	assert.Equal(t, "Projects", got.Name)

	require.NoError(t, h.service.RemoveBookFromCollection(ctx, work.ID, book.Book.ID))
	require.NoError(t, h.service.RemoveCollection(ctx, work.ID))
	collections, err = h.service.ListCollections(ctx)
	require.NoError(t, err)
	assert.Empty(t, collections)
	_, err = h.service.Get(ctx, book.Book.ID)
	require.NoError(t, err, "removing a collection keeps its books")

	_, err = h.service.CreateCollection(ctx, " ")
	require.ErrorIs(t, err, library.ErrInvalidCollectionName)
	require.ErrorIs(t, h.service.RemoveCollection(ctx, work.ID), library.ErrCollectionNotFound)
}
