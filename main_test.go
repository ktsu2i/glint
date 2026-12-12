package main_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"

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

func TestRunMCPServesTheLibraryUntilTheClientLeaves(t *testing.T) {
	testConfigDirectory(t)
	serverTransport, clientTransport := mcpsdk.NewInMemoryTransports()
	done := make(chan error, 1)
	go func() { done <- glint.RunMCP(t.Context(), serverTransport) }()

	client := mcpsdk.NewClient(&mcpsdk.Implementation{Name: "test-client", Version: "test"}, nil)
	session, err := client.Connect(t.Context(), clientTransport, nil)
	require.NoError(t, err)
	assert.Equal(t, "glint", session.InitializeResult().ServerInfo.Name)
	result, err := session.CallTool(t.Context(), &mcpsdk.CallToolParams{Name: "list_books"})
	require.NoError(t, err)
	assert.True(t, result.IsError, "no library exists before the app first runs")

	require.NoError(t, session.Close())
	require.NoError(t, <-done)
}

func TestRunMCPStopsWhenCancelled(t *testing.T) {
	testConfigDirectory(t)
	ctx, cancel := context.WithCancel(t.Context())
	serverTransport, _ := mcpsdk.NewInMemoryTransports()
	done := make(chan error, 1)
	go func() { done <- glint.RunMCP(ctx, serverTransport) }()
	cancel()
	assert.NoError(t, <-done)
}

func TestRunMCPReportsUnavailableConfigurationDirectory(t *testing.T) {
	t.Setenv("HOME", "")
	t.Setenv("XDG_CONFIG_HOME", "")
	serverTransport, _ := mcpsdk.NewInMemoryTransports()
	assert.ErrorContains(t, glint.RunMCP(t.Context(), serverTransport), "resolve user config directory")
}

type failingTransport struct{ err error }

func (t failingTransport) Connect(context.Context) (mcpsdk.Connection, error) { return nil, t.err }

func TestRunMCPReportsTransportFailure(t *testing.T) {
	testConfigDirectory(t)
	transportErr := errors.New("stdio unavailable")
	err := glint.RunMCP(t.Context(), failingTransport{err: transportErr})
	require.ErrorIs(t, err, transportErr)
	assert.ErrorContains(t, err, "serve MCP")
}

func TestRunMainServesMCPOnStandardIO(t *testing.T) {
	testConfigDirectory(t)
	stdin, args := os.Stdin, os.Args
	t.Cleanup(func() { os.Stdin, os.Args = stdin, args })
	reader, writer, err := os.Pipe()
	require.NoError(t, err)
	t.Cleanup(func() { _ = reader.Close() })
	// The client leaves at once, so the server stops at the end of its input.
	require.NoError(t, writer.Close())
	os.Stdin = reader
	os.Args = []string{"Glint", "mcp"}

	var reported []any
	glint.RunMain(func(args ...any) { reported = args })
	assert.Empty(t, reported)
}
