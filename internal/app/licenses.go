package app

import (
	"log/slog"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// licensesFileName is the file scripts/build-macos.sh writes to Contents/Resources of the app bundle.
const licensesFileName = "ThirdPartyLicenses.txt"

// OpenLicenses returns a menu action that opens the third-party licenses bundled with the app.
func OpenLicenses(open func(path string) error) func(*application.Context) {
	return func(*application.Context) {
		executable, err := os.Executable()
		if err != nil {
			slog.Warn("find third-party licenses", "error", err)
			return
		}
		if err := open(licensesPath(executable)); err != nil {
			slog.Warn("open third-party licenses", "error", err)
		}
	}
}

// licensesPath returns where the licenses are in the bundle of the app binary at executable (Contents/MacOS/Glint).
func licensesPath(executable string) string {
	return filepath.Join(filepath.Dir(filepath.Dir(executable)), "Resources", licensesFileName)
}
