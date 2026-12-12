package app_test

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
)

func TestSettingsServiceRoundTripsMCPSettings(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	got, err := service.GetMCPSettings()
	require.NoError(t, err)
	assert.Equal(t, app.MCPSettings{Enabled: true}, got)

	saved, err := service.SaveMCPSettings(app.MCPSettings{Enabled: false})
	require.NoError(t, err)
	assert.Equal(t, app.MCPSettings{Enabled: false}, saved)
	got, err = service.GetMCPSettings()
	require.NoError(t, err)
	assert.Equal(t, app.MCPSettings{Enabled: false}, got)
}

func TestSettingsServiceReturnsTheMCPCommandOfTheRunningBinary(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil)
	dir := t.TempDir()
	binary := filepath.Join(dir, "Glint.app", "Contents", "MacOS", "Glint")
	require.NoError(t, os.MkdirAll(filepath.Dir(binary), 0o700))
	require.NoError(t, os.WriteFile(binary, nil, 0o700))
	link := filepath.Join(dir, "glint")
	require.NoError(t, os.Symlink(binary, link))
	resolvedBinary, err := filepath.EvalSymlinks(binary)
	require.NoError(t, err)

	service.SetExecutable(func() (string, error) { return link, nil })
	command, err := service.GetMCPCommand()
	require.NoError(t, err)
	assert.Equal(t, app.MCPCommand{Path: resolvedBinary, Args: []string{"mcp"}}, command, "symlinks resolve to the app bundle")

	missing := filepath.Join(dir, "missing")
	service.SetExecutable(func() (string, error) { return missing, nil })
	command, err = service.GetMCPCommand()
	require.NoError(t, err)
	assert.Equal(t, missing, command.Path, "a path that cannot be resolved is kept as is")

	service.SetExecutable(func() (string, error) { return "", errors.New("no executable") })
	_, err = service.GetMCPCommand()
	assert.ErrorContains(t, err, "find the Glint executable")
}

func TestSettingsServiceFindsItsOwnExecutableByDefault(t *testing.T) {
	command, err := app.NewSettingsService(newHarness(t).settings, nil, nil).GetMCPCommand()
	require.NoError(t, err)
	assert.True(t, filepath.IsAbs(command.Path))
	assert.Equal(t, []string{"mcp"}, command.Args)
}
