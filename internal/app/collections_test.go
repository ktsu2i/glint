package app_test

import (
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/app"
)

func TestCollectionsGroupBooks(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")

	collections, err := h.service.ListCollections()
	require.NoError(t, err)
	assert.Equal(t, []app.Collection{}, collections)

	work, err := h.service.CreateCollection("Work")
	require.NoError(t, err)
	assert.Equal(t, app.Collection{ID: work.ID, Name: "Work", BookIDs: []string{}}, work)
	require.NoError(t, h.service.AddBookToCollection(work.ID, book.ID))
	require.NoError(t, h.service.RenameCollection(work.ID, "Projects"))

	collections, err = h.service.ListCollections()
	require.NoError(t, err)
	assert.Equal(t, []app.Collection{{ID: work.ID, Name: "Projects", BookIDs: []string{book.ID}}}, collections)

	require.NoError(t, h.service.RemoveBookFromCollection(work.ID, book.ID))
	collections, err = h.service.ListCollections()
	require.NoError(t, err)
	assert.Empty(t, collections[0].BookIDs)
}

func TestCollectionErrorsAreTranslated(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	_, err := h.service.CreateCollection("Work")
	require.NoError(t, err)
	h.useJapanese()

	_, err = h.service.CreateCollection(" ")
	assert.EqualError(t, err, "コレクション名は1〜100文字で入力してください。")
	_, err = h.service.CreateCollection("work")
	assert.EqualError(t, err, "同じ名前のコレクションがすでにあります。")
	assert.EqualError(t, h.service.RenameCollection(999, "Other"), "このコレクションは見つかりません。")
	assert.EqualError(t, h.service.AddBookToCollection(999, book.ID), "このコレクションは見つかりません。")
	assert.EqualError(t, h.service.RemoveBookFromCollection(999, book.ID), "このコレクションは見つかりません。")
	_, err = h.service.RemoveCollection(999)
	assert.EqualError(t, err, "このコレクションは見つかりません。")
}

func TestRemoveCollectionAsksForConfirmationAndKeepsBooks(t *testing.T) {
	h := newHarness(t)
	book := h.importPDF("Guide.pdf")
	work, err := h.service.CreateCollection("Work")
	require.NoError(t, err)
	require.NoError(t, h.service.AddBookToCollection(work.ID, book.ID))
	h.useJapanese()

	removed, err := h.service.RemoveCollection(work.ID)
	require.NoError(t, err)
	assert.False(t, removed, "cancelling the dialog keeps the collection")
	require.Len(t, h.dialogs.asked, 1)
	assert.Equal(t, "削除", h.dialogs.asked[0].Accept)
	assert.True(t, h.dialogs.asked[0].Destructive)
	assert.Contains(t, h.dialogs.asked[0].Message, "「Work」")

	h.dialogs.confirmed = true
	removed, err = h.service.RemoveCollection(work.ID)
	require.NoError(t, err)
	assert.True(t, removed)
	collections, err := h.service.ListCollections()
	require.NoError(t, err)
	assert.Empty(t, collections)
	summaries, err := h.service.ListBooks()
	require.NoError(t, err)
	assert.Len(t, summaries, 1)
}

func TestRemoveCollectionReportsFailures(t *testing.T) {
	h := newHarness(t)
	work, err := h.service.CreateCollection("Work")
	require.NoError(t, err)

	h.dialogs.confirmErr = errors.New("boom")
	removed, err := h.service.RemoveCollection(work.ID)
	assert.False(t, removed)
	assert.ErrorContains(t, err, "confirm collection removal")

	h.dialogs.confirmErr = nil
	h.dialogs.confirmed = true
	h.dialogs.beforeConfirm = func() { require.NoError(t, h.store.Close()) }
	removed, err = h.service.RemoveCollection(work.ID)
	assert.False(t, removed)
	assert.ErrorContains(t, err, "database is closed")
	_, err = h.service.ListCollections()
	assert.ErrorContains(t, err, "database is closed")
}
