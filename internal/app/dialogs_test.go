package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
)

func TestDialogsRejectCancelledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	dialog := app.NewWailsDialogs(nil, nil, nil)
	path, err := dialog.ChooseBookFile(ctx, "Choose book")
	assert.Empty(t, path)
	assert.ErrorIs(t, err, context.Canceled)
	accepted, err := dialog.Confirm(ctx, app.Confirmation{})
	assert.False(t, accepted)
	assert.ErrorIs(t, err, context.Canceled)
}

func TestWailsFileDialogReturnsSelectionAndWrapsErrors(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	promptErr := errors.New("file picker failed")
	dialog := app.NewWailsDialogs(desktop, func(*application.OpenFileDialogStruct) (string, error) {
		return "/books/Guide.pdf", nil
	}, nil)
	path, err := dialog.ChooseBookFile(t.Context(), "Choose book")
	require.NoError(t, err)
	assert.Equal(t, "/books/Guide.pdf", path)

	dialog = app.NewWailsDialogs(desktop, func(*application.OpenFileDialogStruct) (string, error) {
		return "", promptErr
	}, nil)
	_, err = dialog.ChooseBookFile(t.Context(), "Choose book")
	assert.ErrorIs(t, err, promptErr)
	assert.ErrorContains(t, err, "open book dialog")
}

func TestWailsConfirmationOffersAcceptAndCancel(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	request := app.Confirmation{Title: "Remove", Message: "Remove book?", Accept: "Yes", Cancel: "No"}
	for button := range 2 {
		dialog := app.NewWailsDialogs(desktop, nil, func(d *application.MessageDialog) {
			assert.Equal(t, request.Title, d.Title)
			assert.Equal(t, request.Message, d.Message)
			require.Len(t, d.Buttons, 2)
			assert.Equal(t, request.Accept, d.Buttons[0].Label)
			assert.Equal(t, request.Cancel, d.Buttons[1].Label)
			assert.True(t, d.Buttons[1].IsDefault)
			assert.True(t, d.Buttons[1].IsCancel)
			d.Buttons[button].Callback()
		})
		accepted, err := dialog.Confirm(t.Context(), request)
		require.NoError(t, err)
		assert.Equal(t, button == 0, accepted)
	}

	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	dialog := app.NewWailsDialogs(desktop, nil, func(*application.MessageDialog) { cancel() })
	accepted, err := dialog.Confirm(ctx, request)
	assert.ErrorIs(t, err, context.Canceled)
	assert.False(t, accepted)
}
