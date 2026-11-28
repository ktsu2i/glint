package settings

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPageLayoutDefaultsToSinglePage(t *testing.T) {
	manager, _ := newTestManager()

	settings, err := manager.GetPageLayout(t.Context())

	require.NoError(t, err)
	assert.Equal(t, PageLayoutSingle, settings.DefaultLayout)
}

func TestSavePageLayoutResetsEveryBook(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SavePageLayout(t.Context(), PageLayoutSettings{DefaultLayout: PageLayoutSpread})

	require.NoError(t, err)
	assert.Equal(t, PageLayoutSpread, saved.DefaultLayout)
	assert.Equal(t, "spread", store.values[defaultPageLayoutSettingKey])
	assert.Equal(t, 1, store.pageLayoutResets, "saving the default resets the layout of every book")
	loaded, err := manager.GetPageLayout(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestSavePageLayoutRejectsUnknownLayout(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SavePageLayout(t.Context(), PageLayoutSettings{DefaultLayout: "scroll"})
	assert.ErrorIs(t, err, ErrInvalidPageLayout)
	assert.Empty(t, store.values)
	assert.Zero(t, store.pageLayoutResets)

	store.values[defaultPageLayoutSettingKey] = "scroll"
	_, err = manager.GetPageLayout(t.Context())
	assert.ErrorContains(t, err, "invalid saved page layout")
}
