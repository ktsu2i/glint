package app_test

import (
	"testing"
	"testing/synctest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/ktsu2i/glint/internal/app"
)

func TestSettingsWindowReusesOpenWindowAndReopensAfterClose(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	settings := app.NewSettingsWindow(desktop)
	menu := app.ApplicationMenu("Glint", settings.Show, nil)
	item := menu.FindByLabel("Settings…")
	require.NotNil(t, item)
	assert.NotEmpty(t, item.GetAccelerator())
	require.NotNil(t, menu.FindByLabel("App Icons…"))

	settings.Show(nil)
	first := settings.Window()
	require.NotNil(t, first)
	assert.Equal(t, "settings", first.Name())
	settings.Show(nil)
	assert.Same(t, first, settings.Window())

	settings.OnClose(first)(nil)
	assert.Nil(t, settings.Window())

	settings.Show(nil)
	second := settings.Window()
	require.NotNil(t, second)
	assert.NotSame(t, first, second)
	settings.OnClose(first)(nil)
	assert.Same(t, second, settings.Window())
}

func TestWindowAdaptersWithoutNativeHandle(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	window := desktop.Window.NewWithOptions(application.WebviewWindowOptions{Name: "main"})
	controls := app.NewNativeWindowControls(window)
	controls.SetVisible(false)
	controls.SetVisible(true)

	synctest.Test(t, func(t *testing.T) {
		app.CompactFullscreenTitleBar(window)
		window.HandleWindowEvent(uint(events.Mac.WindowWillEnterFullScreen))
		window.HandleWindowEvent(uint(events.Mac.WindowWillExitFullScreen))
		synctest.Wait()
	})
}

func TestIconGalleryWindowIsASingleWindow(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	gallery := app.NewIconGalleryWindow(desktop)

	gallery.Show(nil)
	first := gallery.Window()
	require.NotNil(t, first)
	assert.Equal(t, "icons", first.Name())
	gallery.Show(nil)
	assert.Same(t, first, gallery.Window())

	gallery.OnClose(first)(nil)
	assert.Nil(t, gallery.Window())
}
