package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestPageLayoutDefaultsToSinglePage(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetPageLayout(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.PageLayoutSingle, got.DefaultLayout)
}

func TestSavePageLayoutResetsEveryBook(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SavePageLayout(t.Context(), settings.PageLayoutSettings{DefaultLayout: settings.PageLayoutSpread})

	require.NoError(t, err)
	assert.Equal(t, settings.PageLayoutSpread, saved.DefaultLayout)
	assert.Equal(t, "spread", store.values[settings.DefaultPageLayoutSettingKey])
	assert.Equal(t, 1, store.pageLayoutResets, "saving the default resets the layout of every book")
	loaded, err := manager.GetPageLayout(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestSavePageLayoutRejectsUnknownLayout(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SavePageLayout(t.Context(), settings.PageLayoutSettings{DefaultLayout: "scroll"})
	assert.ErrorIs(t, err, settings.ErrInvalidPageLayout)
	assert.Empty(t, store.values)
	assert.Zero(t, store.pageLayoutResets)

	store.values[settings.DefaultPageLayoutSettingKey] = "scroll"
	_, err = manager.GetPageLayout(t.Context())
	assert.ErrorContains(t, err, "invalid saved page layout")
}
