package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestLanguageRejectsInvalidPersistedLanguage(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.LanguageSettingKey] = "fr"
	_, err := manager.GetLanguage(t.Context())
	assert.ErrorContains(t, err, "invalid saved language")
}

func TestLanguageDefaultsToEnglish(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetLanguage(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.LanguageEnglish, got.Language)
}

func TestLanguagePersistsSupportedPreference(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveLanguage(t.Context(), settings.SaveLanguageSettingsRequest{Language: settings.LanguageJapanese})
	require.NoError(t, err)
	assert.Equal(t, settings.LanguageJapanese, saved.Language)
	assert.Equal(t, "ja", store.values[settings.LanguageSettingKey])

	loaded, err := manager.GetLanguage(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.LanguageJapanese, loaded.Language)

	_, err = manager.SaveLanguage(t.Context(), settings.SaveLanguageSettingsRequest{Language: "fr"})
	assert.ErrorIs(t, err, settings.ErrInvalidLanguage, "unsupported language must fail")
}
