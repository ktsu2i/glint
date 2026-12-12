package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestAccentDefaultsToEvergreen(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetAccent(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.AccentEvergreen, got.Accent)
}

func TestAccentPersistsEverySupportedAccent(t *testing.T) {
	for _, accent := range []settings.Accent{
		settings.AccentEvergreen,
		settings.AccentViolet,
		settings.AccentEmber,
		settings.AccentCobalt,
		settings.AccentCoral,
		settings.AccentGraphite,
	} {
		t.Run(string(accent), func(t *testing.T) {
			manager, store := newTestManager()

			saved, err := manager.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: accent})

			require.NoError(t, err)
			assert.Equal(t, accent, saved.Accent)
			assert.Equal(t, string(accent), store.values[settings.AppearanceAccentSettingKey])

			loaded, err := manager.GetAccent(t.Context())
			require.NoError(t, err)
			assert.Equal(t, accent, loaded.Accent)
		})
	}
}

func TestAccentRejectsUnsupportedAccent(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: "teal"})

	assert.ErrorIs(t, err, settings.ErrInvalidAccent)
	assert.NotContains(t, store.values, settings.AppearanceAccentSettingKey)
}

func TestAccentRejectsInvalidPersistedAccent(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceAccentSettingKey] = "teal"

	_, err := manager.GetAccent(t.Context())

	assert.ErrorContains(t, err, "invalid saved accent")
}
