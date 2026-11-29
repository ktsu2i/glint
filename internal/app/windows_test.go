package app

import (
	"testing"
	"testing/synctest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

func TestSettingsWindowReusesOpenWindowAndReopensAfterClose(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	settings := NewSettingsWindow(desktop)
	menu := ApplicationMenu("Glint", settings.Show)
	item := menu.FindByLabel("Settings…")
	require.NotNil(t, item)
	assert.NotEmpty(t, item.GetAccelerator())

	settings.Show(nil)
	first := settings.window
	require.NotNil(t, first)
	assert.Equal(t, "settings", first.Name())
	settings.Show(nil)
	assert.Same(t, first, settings.window)

	settings.onClose(first)(nil)
	assert.Nil(t, settings.window)

	settings.Show(nil)
	second := settings.window
	require.NotNil(t, second)
	assert.NotSame(t, first, second)
	settings.onClose(first)(nil)
	assert.Same(t, second, settings.window)
}

func TestWindowAdaptersWithoutNativeHandle(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	window := desktop.Window.NewWithOptions(application.WebviewWindowOptions{Name: "main"})
	controls := NewNativeWindowControls(window)
	controls.SetVisible(false)
	controls.SetVisible(true)

	synctest.Test(t, func(t *testing.T) {
		CompactFullscreenTitleBar(window)
		window.HandleWindowEvent(uint(events.Mac.WindowWillEnterFullScreen))
		window.HandleWindowEvent(uint(events.Mac.WindowWillExitFullScreen))
		synctest.Wait()
	})
}
