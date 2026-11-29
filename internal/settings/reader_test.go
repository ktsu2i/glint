package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestReaderSettingsDefault(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetReader(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ReaderSettings{EPUBFontScale: settings.DefaultEPUBFontScale}, got)
}

func TestReaderSettingsPersist(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveReader(t.Context(), settings.ReaderSettings{EPUBFontScale: 140})

	require.NoError(t, err)
	assert.Equal(t, settings.ReaderSettings{EPUBFontScale: 140}, saved)
	assert.Equal(t, "140", store.values[settings.ReaderEPUBFontScaleSettingKey])
	loaded, err := manager.GetReader(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestReaderSettingsRejectInvalidValues(t *testing.T) {
	manager, store := newTestManager()

	for _, request := range []settings.ReaderSettings{
		{EPUBFontScale: settings.MinEPUBFontScale - 1},
		{EPUBFontScale: settings.MaxEPUBFontScale + 1},
	} {
		_, err := manager.SaveReader(t.Context(), request)
		assert.ErrorIs(t, err, settings.ErrInvalidReaderSettings)
	}
	assert.Empty(t, store.values)

	store.values[settings.ReaderEPUBFontScaleSettingKey] = "huge"
	_, err := manager.GetReader(t.Context())
	assert.ErrorContains(t, err, "invalid saved EPUB font scale")
}
