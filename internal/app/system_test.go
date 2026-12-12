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

type fakeUpdater struct {
	available bool
	automatic bool
	checks    int
}

func (u *fakeUpdater) Enabled() bool                  { return u.available }
func (u *fakeUpdater) AutomaticallyChecks() bool      { return u.automatic }
func (u *fakeUpdater) SetAutomaticallyChecks(on bool) { u.automatic = on }
func (u *fakeUpdater) CheckNow()                      { u.checks++ }

func homeAt(path string) func() (string, error) {
	return func() (string, error) { return path, nil }
}

func TestSystemServiceReportsAppInfoAndControlsUpdates(t *testing.T) {
	home := t.TempDir()
	data := filepath.Join(home, "Library", "Application Support", "Glint")
	updater := &fakeUpdater{available: true, automatic: true}
	service := app.NewSystemService(nil, "0.10.0", data)
	service.SetSystemPlatform(updater, nil, homeAt(home))

	assert.Equal(t, app.AppInfo{
		Version:               "0.10.0",
		DataDirectory:         filepath.Join("~", "Library", "Application Support", "Glint"),
		UpdatesAvailable:      true,
		AutomaticUpdateChecks: true,
	}, service.GetAppInfo())

	assert.Equal(t, app.UpdateSettings{AutomaticChecks: false}, service.SaveUpdateSettings(app.UpdateSettings{AutomaticChecks: false}))
	assert.False(t, updater.automatic)
	assert.False(t, service.GetAppInfo().AutomaticUpdateChecks)

	service.CheckForUpdates()
	assert.Equal(t, 1, updater.checks)
}

func TestSystemServiceWithoutUpdaterLeavesUpdatesAlone(t *testing.T) {
	updater := &fakeUpdater{available: false, automatic: true}
	service := app.NewSystemService(nil, "dev", "/data/Glint")
	service.SetSystemPlatform(updater, nil, homeAt("/Users/reader"))

	info := service.GetAppInfo()
	assert.False(t, info.UpdatesAvailable)
	assert.False(t, info.AutomaticUpdateChecks)
	assert.Equal(t, "/data/Glint", info.DataDirectory)
	assert.Equal(t, app.UpdateSettings{}, service.SaveUpdateSettings(app.UpdateSettings{AutomaticChecks: false}))
	assert.True(t, updater.automatic)
	service.CheckForUpdates()
	assert.Zero(t, updater.checks)
}

func TestSystemServiceShortensOnlyPathsInsideHome(t *testing.T) {
	tests := []struct {
		name string
		home func() (string, error)
		data string
		want string
	}{
		{"home itself", homeAt("/Users/reader"), "/Users/reader", "~"},
		{"sibling folder", homeAt("/Users/reader"), "/Users/reader2/Glint", "/Users/reader2/Glint"},
		{"no home", homeAt(""), "/Users/reader/Glint", "/Users/reader/Glint"},
		{"home fails", func() (string, error) { return "", errors.New("no home") }, "/x/Glint", "/x/Glint"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			service := app.NewSystemService(nil, "dev", test.data)
			service.SetSystemPlatform(&fakeUpdater{}, nil, test.home)
			assert.Equal(t, test.want, service.GetAppInfo().DataDirectory)
		})
	}
}

func TestSystemServiceShowsTheDataDirectory(t *testing.T) {
	data := filepath.Join(t.TempDir(), "Glint")
	var opened []string
	service := app.NewSystemService(nil, "dev", data)
	service.SetSystemPlatform(&fakeUpdater{}, func(path string) error {
		opened = append(opened, path)
		return nil
	}, homeAt(""))

	require.ErrorIs(t, service.ShowDataDirectory(), app.ErrNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))
	require.NoError(t, service.ShowDataDirectory())

	assert.Equal(t, []string{data}, opened)
	assert.DirExists(t, data)
}

func TestSystemServiceReportsFolderFailures(t *testing.T) {
	file := filepath.Join(t.TempDir(), "file")
	require.NoError(t, os.WriteFile(file, nil, 0o600))
	service := app.NewSystemService(nil, "dev", filepath.Join(file, "Glint"))
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))
	require.ErrorContains(t, service.ShowDataDirectory(), "create the data folder")

	service = app.NewSystemService(nil, "dev", t.TempDir())
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))
	require.ErrorIs(t, service.ShowDataDirectory(), app.ErrNotReady)

	failure := errors.New("finder is busy")
	service.SetSystemPlatform(&fakeUpdater{}, func(string) error { return failure }, homeAt(""))
	err := service.ShowDataDirectory()
	require.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "open the data folder")
}

func TestDefaultUpdaterIsOffWithoutSparkle(t *testing.T) {
	enabled, automatic := app.UseDefaultUpdater()

	assert.False(t, enabled)
	assert.False(t, automatic)
}
