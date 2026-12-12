package app_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/settings"
)

func TestMainWindowBackgroundFollowsTheSavedTheme(t *testing.T) {
	h := newHarness(t)
	assert.Equal(t, application.NewRGB(231, 235, 233), app.MainWindowBackground(t.Context(), h.settings))

	for accent, want := range map[settings.Accent]application.RGBA{
		settings.AccentViolet:   application.NewRGB(233, 232, 236),
		settings.AccentEmber:    application.NewRGB(237, 234, 230),
		settings.AccentCobalt:   application.NewRGB(231, 233, 236),
		settings.AccentCoral:    application.NewRGB(238, 232, 232),
		settings.AccentGraphite: application.NewRGB(234, 234, 234),
	} {
		_, err := h.settings.SaveAccent(t.Context(), settings.SaveAccentSettingsRequest{Accent: accent})
		require.NoError(t, err)
		assert.Equal(t, want, app.MainWindowBackground(t.Context(), h.settings), accent)
	}
}

func TestMainWindowBackgroundFallsBackToEvergreenWhenTheSavedThemeIsBroken(t *testing.T) {
	h := newHarness(t)
	require.NoError(t, h.store.SaveSetting(t.Context(), "appearance.accent", "teal"))

	assert.Equal(t, application.NewRGB(231, 235, 233), app.MainWindowBackground(t.Context(), h.settings))
}
