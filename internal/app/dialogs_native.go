//go:build !verify

package app

import "github.com/wailsapp/wails/v3/pkg/application"

func newDialogs(desktop *application.App) dialogs {
	return wailsDialogs{
		app:        desktop,
		prompt:     (*application.OpenFileDialogStruct).PromptForSingleSelection,
		promptMany: (*application.OpenFileDialogStruct).PromptForMultipleSelection,
		show:       showMessageDialog,
	}
}

func newBrowser(desktop *application.App) browser { return newWailsBrowser(desktop) }
