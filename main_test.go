package main_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	glint "github.com/ktsu2i/glint"
	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/settings"
)

func testConfigDirectory(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	t.Setenv("HOME", dir)
	t.Setenv("XDG_CONFIG_HOME", dir)
	base, err := os.UserConfigDir()
	require.NoError(t, err)
	return base
}

func TestResolveDataDirectoryUsesApplicationName(t *testing.T) {
	base := testConfigDirectory(t)
	got, err := glint.ResolveDataDirectory()
	require.NoError(t, err)
	assert.Equal(t, filepath.Join(base, glint.DataDirectoryName), got)
}

func TestRunReportsUnavailableConfigurationDirectory(t *testing.T) {
	t.Setenv("HOME", "")
	t.Setenv("XDG_CONFIG_HOME", "")
	var reported []any
	glint.RunMain(func(args ...any) { reported = args })
	require.Len(t, reported, 1)
	err, ok := reported[0].(error)
	require.True(t, ok)
	assert.ErrorContains(t, err, "resolve user config directory")
}

func TestRunReportsDatabaseFailure(t *testing.T) {
	base := testConfigDirectory(t)
	require.NoError(t, os.MkdirAll(base, 0o700))
	require.NoError(t, os.WriteFile(filepath.Join(base, glint.DataDirectoryName), nil, 0o600))
	assert.ErrorContains(t, glint.Run(), "create library database directory")
}

func TestShutdownSavesWindowStateAndClosesLibrary(t *testing.T) {
	path := filepath.Join(t.TempDir(), "library.sqlite3")
	store := library.New(path)
	require.NoError(t, store.Connect())
	manager := settings.NewManager(store)
	ctx := t.Context()
	expected := settings.WindowState{Bounds: settings.WindowBounds{X: 30, Y: 20, Width: 1200, Height: 800}}
	require.NoError(t, manager.SaveMainWindowState(ctx, expected))
	window := app.NewMainWindowState(manager)
	options := window.Options(ctx, application.WebviewWindowOptions{})
	assert.Equal(t, expected.Bounds.Width, options.Width)

	glint.SaveAndClose(window, store)()
	_, err := store.List(ctx)
	assert.ErrorContains(t, err, "database is closed")

	reopened := library.New(path)
	require.NoError(t, reopened.Connect())
	t.Cleanup(func() { _ = reopened.Close() })
	saved, found, err := settings.NewManager(reopened).GetMainWindowState(ctx)
	require.NoError(t, err)
	assert.True(t, found)
	assert.Equal(t, expected, saved)
}

func TestApplicationStartedCallsUpdater(t *testing.T) {
	assert.NotPanics(t, func() { glint.StartUpdater(nil) })
}

func TestApplicationStartedRestoresTheAppIcon(t *testing.T) {
	store := library.New(filepath.Join(t.TempDir(), "library.sqlite3"))
	require.NoError(t, store.Connect())
	t.Cleanup(func() { _ = store.Close() })

	assert.NotPanics(t, func() { glint.RestoreAppIcon(settings.NewManager(store), app.NewAccentAppIcon())(nil) })
}
