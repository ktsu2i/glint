package app_test

import (
	"errors"
	"os"
	"path/filepath"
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

func TestOpenLicensesOpensBundledFile(t *testing.T) {
	executable, err := os.Executable()
	require.NoError(t, err)
	want := filepath.Join(filepath.Dir(filepath.Dir(executable)), "Resources", "ThirdPartyLicenses.txt")

	var opened []string
	openLicenses := app.OpenLicenses(func(path string) error {
		opened = append(opened, path)
		return nil
	})
	menu := app.ApplicationMenu("Glint", nil, openLicenses)
	require.NotNil(t, menu.FindByLabel("View Dependency Licenses"))
	openLicenses(nil)
	assert.Equal(t, []string{want}, opened)

	app.OpenLicenses(func(string) error { return errors.New("open failed") })(nil)
}
