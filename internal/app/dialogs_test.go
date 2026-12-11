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
	dialog := app.NewWailsDialogs(nil, nil, nil, nil)
	path, err := dialog.ChooseBookFile(ctx, "Choose book")
	assert.Empty(t, path)
	assert.ErrorIs(t, err, context.Canceled)
	paths, err := dialog.ChooseBookFiles(ctx, "Choose books")
	assert.Empty(t, paths)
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
	}, nil, nil)
	path, err := dialog.ChooseBookFile(t.Context(), "Choose book")
	require.NoError(t, err)
	assert.Equal(t, "/books/Guide.pdf", path)

	dialog = app.NewWailsDialogs(desktop, func(*application.OpenFileDialogStruct) (string, error) {
		return "", promptErr
	}, nil, nil)
	_, err = dialog.ChooseBookFile(t.Context(), "Choose book")
	assert.ErrorIs(t, err, promptErr)
	assert.ErrorContains(t, err, "open book dialog")
}

func TestWailsFileDialogReturnsSeveralSelectionsAndWrapsErrors(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	promptErr := errors.New("file picker failed")
	dialog := app.NewWailsDialogs(desktop, nil, func(*application.OpenFileDialogStruct) ([]string, error) {
		return []string{"/books/Guide.pdf", "/books/Notes.epub"}, nil
	}, nil)
	paths, err := dialog.ChooseBookFiles(t.Context(), "Choose books")
	require.NoError(t, err)
	assert.Equal(t, []string{"/books/Guide.pdf", "/books/Notes.epub"}, paths)

	dialog = app.NewWailsDialogs(desktop, nil, func(*application.OpenFileDialogStruct) ([]string, error) {
		return nil, promptErr
	}, nil)
	_, err = dialog.ChooseBookFiles(t.Context(), "Choose books")
	assert.ErrorIs(t, err, promptErr)
	assert.ErrorContains(t, err, "open book dialog")
}

func TestWailsConfirmationOffersAcceptAndCancel(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	request := app.Confirmation{Title: "Remove", Message: "Remove book?", Accept: "Yes", Cancel: "No"}
	for button := range 2 {
		dialog := app.NewWailsDialogs(desktop, nil, nil, func(d *application.MessageDialog, destructive *application.Button) {
			assert.Equal(t, request.Title, d.Title)
			assert.Equal(t, request.Message, d.Message)
			assert.Equal(t, application.QuestionDialogType, d.DialogType)
			assert.Nil(t, destructive)
			require.Len(t, d.Buttons, 2)
			assert.Equal(t, request.Cancel, d.Buttons[0].Label, "cancel is added first so that it sits on the left")
			assert.False(t, d.Buttons[0].IsDefault, "no button answers Return")
			assert.True(t, d.Buttons[0].IsCancel)
			assert.Equal(t, request.Accept, d.Buttons[1].Label)
			assert.False(t, d.Buttons[1].IsDefault)
			d.Buttons[button].Callback()
		})
		accepted, err := dialog.Confirm(t.Context(), request)
		require.NoError(t, err)
		assert.Equal(t, button == 1, accepted)
	}

	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	dialog := app.NewWailsDialogs(desktop, nil, nil, func(*application.MessageDialog, *application.Button) { cancel() })
	accepted, err := dialog.Confirm(ctx, request)
	assert.ErrorIs(t, err, context.Canceled)
	assert.False(t, accepted)
}

func TestWailsDestructiveConfirmationWarnsAndMarksAccept(t *testing.T) {
	desktop := application.New(application.Options{Name: "Glint tests"})
	request := app.Confirmation{Title: "Remove", Message: "Remove book?", Accept: "Remove", Cancel: "Cancel", Destructive: true}
	dialog := app.NewWailsDialogs(desktop, nil, nil, func(d *application.MessageDialog, destructive *application.Button) {
		assert.Equal(t, application.WarningDialogType, d.DialogType)
		require.Len(t, d.Buttons, 2)
		assert.Same(t, d.Buttons[1], destructive)
		assert.Equal(t, request.Accept, destructive.Label)
		destructive.Callback()
	})
	accepted, err := dialog.Confirm(t.Context(), request)
	require.NoError(t, err)
	assert.True(t, accepted)
}
