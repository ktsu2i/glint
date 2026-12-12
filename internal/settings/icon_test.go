package settings_test

import (
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestIconDefaultsToTheThemeUntilOneIsSaved(t *testing.T) {
	manager, store := newTestManager()

	got, err := manager.GetIcon(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.Icon(settings.AccentEvergreen), got.Icon)

	store.values[settings.AppearanceAccentSettingKey] = "violet"
	got, err = manager.GetIcon(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.Icon(settings.AccentViolet), got.Icon)
}

func TestIconPersistsEveryArtwork(t *testing.T) {
	for _, icon := range []settings.Icon{
		"evergreen", "violet", "ember", "cobalt", "coral", "graphite",
		"evergreen-light", "violet-light", "ember-light", "cobalt-light", "coral-light", "graphite-light",
		"gradient-violet", "neon-ember", "glass-cobalt", "clay-coral", "gold-foil", "diamond", "pixel", "walnut",
	} {
		t.Run(string(icon), func(t *testing.T) {
			manager, store := newTestManager()

			saved, err := manager.SaveIcon(t.Context(), settings.SaveIconSettingsRequest{Icon: icon})

			require.NoError(t, err)
			assert.Equal(t, icon, saved.Icon)
			assert.Equal(t, string(icon), store.values[settings.AppearanceIconSettingKey])
			loaded, err := manager.GetIcon(t.Context())
			require.NoError(t, err)
			assert.Equal(t, icon, loaded.Icon)
		})
	}
}

func TestSavingAThemeKeepsTheIconItShowedBefore(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceAccentSettingKey] = "ember"

	_, err := manager.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: settings.AccentCobalt})
	require.NoError(t, err)

	got, err := manager.GetIcon(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.Icon(settings.AccentEmber), got.Icon)
}

func TestSavingAThemeLeavesASavedIconAlone(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceIconSettingKey] = "coral"

	_, err := manager.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: settings.AccentCobalt})
	require.NoError(t, err)

	assert.Equal(t, "coral", store.values[settings.AppearanceIconSettingKey])
}

func TestSavingAThemeOverABrokenThemePinsNoIcon(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceAccentSettingKey] = "teal"

	_, err := manager.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: settings.AccentCobalt})
	require.NoError(t, err)

	assert.NotContains(t, store.values, settings.AppearanceIconSettingKey)
}

func TestSavingAThemeReportsAFailedThemeWrite(t *testing.T) {
	manager, store := newTestManager()
	failure := errors.New("theme write failed")
	store.writeErrs = map[string]error{settings.AppearanceAccentSettingKey: failure}

	_, err := manager.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: settings.AccentCobalt})

	assert.ErrorIs(t, err, failure)
	assert.NotContains(t, store.values, settings.AppearanceAccentSettingKey)
}

func TestIconRejectsUnsupportedIcon(t *testing.T) {
	for _, icon := range []settings.Icon{"theme", "teal-light", "violet-dark", "-light", "violet-light-light", "gold-foil-light", "../gold-foil", "Gold-Foil", "gallery"} {
		t.Run(string(icon), func(t *testing.T) {
			manager, store := newTestManager()

			_, err := manager.SaveIcon(t.Context(), settings.SaveIconSettingsRequest{Icon: icon})

			assert.ErrorIs(t, err, settings.ErrInvalidIcon)
			assert.NotContains(t, store.values, settings.AppearanceIconSettingKey)
		})
	}
}

func TestIconRejectsInvalidPersistedIcon(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceIconSettingKey] = "teal"

	_, err := manager.GetIcon(t.Context())

	assert.ErrorContains(t, err, "invalid saved icon")
}

func TestIconReportsABrokenThemeUntilOneIsSaved(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceAccentSettingKey] = "teal"

	_, err := manager.GetIcon(t.Context())

	assert.ErrorContains(t, err, "invalid saved accent")
}
