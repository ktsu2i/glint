package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestReaderBarsSettingsDefaultToShown(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetReaderBars(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ReaderBarsSettings{ShowOnOpen: true}, got)
}

func TestReaderBarsSettingsPersist(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveReaderBars(t.Context(), settings.ReaderBarsSettings{ShowOnOpen: false})

	require.NoError(t, err)
	assert.Equal(t, settings.ReaderBarsSettings{ShowOnOpen: false}, saved)
	assert.Equal(t, "false", store.values[settings.ReaderBarsShowOnOpenSettingKey])
	loaded, err := manager.GetReaderBars(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)

	_, err = manager.SaveReaderBars(t.Context(), settings.ReaderBarsSettings{ShowOnOpen: true})
	require.NoError(t, err)
	loaded, err = manager.GetReaderBars(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.ReaderBarsSettings{ShowOnOpen: true}, loaded)
}

func TestReaderBarsSettingsRejectInvalidSavedValue(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.ReaderBarsShowOnOpenSettingKey] = "sometimes"

	_, err := manager.GetReaderBars(t.Context())

	assert.ErrorContains(t, err, "invalid saved reader bars setting")
}
