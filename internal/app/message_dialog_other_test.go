//go:build (!darwin || !cgo) && !verify

package app_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
)

func TestMessageDialogIsNotShownBeforeTheAppStarts(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	dialog := desktop.Dialog.Question().SetTitle("Remove").SetMessage("Remove book?")
	clicked := false
	dialog.AddButton("Remove").OnClick(func() { clicked = true })

	app.ShowMessageDialog(dialog, nil)
	assert.False(t, clicked)
}
