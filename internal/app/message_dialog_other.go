//go:build (!darwin || !cgo) && !verify

package app

import "github.com/wailsapp/wails/v3/pkg/application"

// showMessageDialog shows the Wails dialog, which cannot mark a button as
// destructive outside macOS.
func showMessageDialog(dialog *application.MessageDialog, _ *application.Button) {
	dialog.Show()
}
