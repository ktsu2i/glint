package app

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestDialogsRejectCancelledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	dialog := wailsDialogs{}
	path, err := dialog.chooseBookFile(ctx, "Choose book")
	assert.Empty(t, path)
	assert.ErrorIs(t, err, context.Canceled)
	accepted, err := dialog.confirm(ctx, confirmation{})
	assert.False(t, accepted)
	assert.ErrorIs(t, err, context.Canceled)
}

func TestWailsFileDialogReturnsSelectionAndWrapsErrors(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	promptErr := errors.New("file picker failed")
	dialog := wailsDialogs{app: desktop, prompt: func(*application.OpenFileDialogStruct) (string, error) {
		return "/books/Guide.pdf", nil
	}}
	path, err := dialog.chooseBookFile(t.Context(), "Choose book")
	require.NoError(t, err)
	assert.Equal(t, "/books/Guide.pdf", path)

	dialog.prompt = func(*application.OpenFileDialogStruct) (string, error) {
		return "", promptErr
	}
	_, err = dialog.chooseBookFile(t.Context(), "Choose book")
	assert.ErrorIs(t, err, promptErr)
	assert.ErrorContains(t, err, "open book dialog")
}

func TestWailsConfirmationOffersAcceptAndCancel(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	request := confirmation{title: "Remove", message: "Remove book?", accept: "Yes", cancel: "No"}
	for button := range 2 {
		dialog := wailsDialogs{app: desktop, show: func(d *application.MessageDialog) {
			assert.Equal(t, request.title, d.Title)
			assert.Equal(t, request.message, d.Message)
			require.Len(t, d.Buttons, 2)
			assert.Equal(t, request.accept, d.Buttons[0].Label)
			assert.Equal(t, request.cancel, d.Buttons[1].Label)
			assert.True(t, d.Buttons[1].IsDefault)
			assert.True(t, d.Buttons[1].IsCancel)
			d.Buttons[button].Callback()
		}}
		accepted, err := dialog.confirm(t.Context(), request)
		require.NoError(t, err)
		assert.Equal(t, button == 0, accepted)
	}

	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	dialog := wailsDialogs{app: desktop, show: func(*application.MessageDialog) { cancel() }}
	accepted, err := dialog.confirm(ctx, request)
	assert.ErrorIs(t, err, context.Canceled)
	assert.False(t, accepted)
}
