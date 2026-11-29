package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestLibrarySettingsDefaultToRecent(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetLibrary(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.LibrarySortRecent, got.SortOrder)
}

func TestLibrarySettingsPersistSortOrder(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveLibrary(t.Context(), settings.LibrarySettings{SortOrder: settings.LibrarySortTitle})

	require.NoError(t, err)
	assert.Equal(t, settings.LibrarySortTitle, saved.SortOrder)
	assert.Equal(t, "title", store.values[settings.LibrarySortOrderSettingKey])
	loaded, err := manager.GetLibrary(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.LibrarySortTitle, loaded.SortOrder)
}

func TestLibrarySettingsRejectUnknownSortOrder(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SaveLibrary(t.Context(), settings.LibrarySettings{SortOrder: "size"})
	assert.ErrorIs(t, err, settings.ErrInvalidLibrarySortOrder)
	assert.Empty(t, store.values)

	store.values[settings.LibrarySortOrderSettingKey] = "size"
	_, err = manager.GetLibrary(t.Context())
	assert.ErrorContains(t, err, "invalid saved library sort order")
}
