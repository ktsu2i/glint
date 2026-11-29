package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestAppearanceDefaultsToSystem(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetAppearance(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ThemeSystem, got.Theme)
}

func TestAppearancePersistsSupportedTheme(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveAppearance(t.Context(), settings.SaveAppearanceSettingsRequest{Theme: settings.ThemeDark})

	require.NoError(t, err)
	assert.Equal(t, settings.ThemeDark, saved.Theme)
	assert.Equal(t, "dark", store.values[settings.AppearanceThemeSettingKey])

	loaded, err := manager.GetAppearance(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.ThemeDark, loaded.Theme)
}

func TestAppearanceRejectsUnsupportedTheme(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SaveAppearance(t.Context(), settings.SaveAppearanceSettingsRequest{Theme: "sepia"})

	assert.ErrorIs(t, err, settings.ErrInvalidTheme)
	assert.NotContains(t, store.values, settings.AppearanceThemeSettingKey)
}

func TestAppearanceRejectsInvalidPersistedTheme(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceThemeSettingKey] = "sepia"

	_, err := manager.GetAppearance(t.Context())

	assert.ErrorContains(t, err, "invalid saved theme")
}
