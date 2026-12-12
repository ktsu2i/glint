package app

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/update"
)

// AppInfo describes the running app for the General settings.
type AppInfo struct {
	Version string `json:"version"`
	// DataDirectory is where the library lives, shortened with ~ for display.
	DataDirectory string `json:"dataDirectory"`
	// UpdatesAvailable is false in builds without Sparkle, which cannot update themselves.
	UpdatesAvailable      bool `json:"updatesAvailable"`
	AutomaticUpdateChecks bool `json:"automaticUpdateChecks"`
}

type UpdateSettings struct {
	AutomaticChecks bool `json:"automaticChecks"`
}

// updater checks for new versions of Glint.
type updater interface {
	enabled() bool
	automaticallyChecks() bool
	setAutomaticallyChecks(enabled bool)
	checkNow()
}

var _ updater = sparkleUpdater{}

type sparkleUpdater struct{}

func (sparkleUpdater) enabled() bool                  { return update.Enabled }
func (sparkleUpdater) automaticallyChecks() bool      { return update.AutomaticallyChecks() }
func (sparkleUpdater) setAutomaticallyChecks(on bool) { update.SetAutomaticallyChecks(on) }
func (sparkleUpdater) checkNow()                      { update.CheckNow() }

// SystemService covers the app itself: its version, updates, and where its data lives.
type SystemService struct {
	base
	version       string
	dataDirectory string
	updater       updater
	openFile      func(path string) error
	home          func() (string, error)
}

func NewSystemService(desktop *application.App, version, dataDirectory string) *SystemService {
	openFile := func(string) error { return errNotReady }
	if desktop != nil {
		openFile = desktop.Browser.OpenFile
	}
	return &SystemService{
		version:       version,
		dataDirectory: dataDirectory,
		updater:       sparkleUpdater{},
		openFile:      openFile,
		home:          os.UserHomeDir,
	}
}

func (s *SystemService) GetAppInfo() AppInfo {
	info := AppInfo{
		Version:          s.version,
		DataDirectory:    s.displayPath(s.dataDirectory),
		UpdatesAvailable: s.updater.enabled(),
	}
	if info.UpdatesAvailable {
		info.AutomaticUpdateChecks = s.updater.automaticallyChecks()
	}
	return info
}

func (s *SystemService) SaveUpdateSettings(request UpdateSettings) UpdateSettings {
	if !s.updater.enabled() {
		return UpdateSettings{}
	}
	s.updater.setAutomaticallyChecks(request.AutomaticChecks)
	return UpdateSettings{AutomaticChecks: s.updater.automaticallyChecks()}
}

// CheckForUpdates asks the updater to check now; it shows the result in its own window.
func (s *SystemService) CheckForUpdates() {
	if s.updater.enabled() {
		s.updater.checkNow()
	}
}

// ShowDataDirectory opens the folder that holds the library in Finder.
func (s *SystemService) ShowDataDirectory() error {
	if !s.ready() {
		return errNotReady
	}
	if err := os.MkdirAll(s.dataDirectory, 0o750); err != nil {
		return fmt.Errorf("create the data folder: %w", err)
	}
	if err := s.openFile(s.dataDirectory); err != nil {
		return fmt.Errorf("open the data folder: %w", err)
	}
	return nil
}

func (s *SystemService) displayPath(path string) string {
	home, err := s.home()
	if err != nil || home == "" {
		return path
	}
	if path == home {
		return "~"
	}
	if rest, ok := strings.CutPrefix(path, home+string(filepath.Separator)); ok {
		return "~" + string(filepath.Separator) + rest
	}
	return path
}
