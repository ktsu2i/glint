package app

import (
	"context"
	"fmt"

	"github.com/wailsapp/wails/v3/pkg/application"
)

type dialogs interface {
	chooseBookFile(ctx context.Context, title string) (string, error)
	// chooseBookFiles lets the user pick several books at once. It returns
	// no paths when the dialog is cancelled.
	chooseBookFiles(ctx context.Context, title string) ([]string, error)
	confirm(ctx context.Context, request confirmation) (bool, error)
}

type confirmation struct {
	title   string
	message string
	accept  string
	cancel  string
	// destructive marks the accept button as removing something, so the
	// dialog warns and shows that button in red.
	destructive bool
}

var _ dialogs = wailsDialogs{}

type wailsDialogs struct {
	app        *application.App
	prompt     func(*application.OpenFileDialogStruct) (string, error)
	promptMany func(*application.OpenFileDialogStruct) ([]string, error)
	// show displays the dialog. destructive is the button that removes
	// something, or nil.
	show func(dialog *application.MessageDialog, destructive *application.Button)
}

func (d wailsDialogs) chooseBookFile(ctx context.Context, title string) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	path, err := d.prompt(d.bookFileDialog(title, false))
	if err != nil {
		return "", fmt.Errorf("open book dialog: %w", err)
	}
	return path, nil
}

func (d wailsDialogs) chooseBookFiles(ctx context.Context, title string) ([]string, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	paths, err := d.promptMany(d.bookFileDialog(title, true))
	if err != nil {
		return nil, fmt.Errorf("open book dialog: %w", err)
	}
	return paths, nil
}

func (d wailsDialogs) bookFileDialog(title string, multiple bool) *application.OpenFileDialogStruct {
	return d.app.Dialog.OpenFileWithOptions(&application.OpenFileDialogOptions{
		Title:                   title,
		CanChooseFiles:          true,
		AllowsMultipleSelection: multiple,
		ResolvesAliases:         true,
		Filters: []application.FileFilter{
			{DisplayName: "Books (*.pdf;*.epub)", Pattern: "*.pdf;*.epub"},
			{DisplayName: "PDF files (*.pdf)", Pattern: "*.pdf"},
			{DisplayName: "EPUB files (*.epub)", Pattern: "*.epub"},
		},
	})
}

func (d wailsDialogs) confirm(ctx context.Context, request confirmation) (bool, error) {
	if err := ctx.Err(); err != nil {
		return false, err
	}
	response := make(chan bool, 1)
	dialog := d.app.Dialog.Question()
	if request.destructive {
		dialog = d.app.Dialog.Warning()
	}
	dialog.SetTitle(request.title).SetMessage(request.message)
	// macOS lays buttons out from the last one added, so adding cancel first
	// puts it on the left and the action on the right. Cancel answers Escape
	// only: NSAlert moves the Return button to the right edge unless its
	// title matches "Cancel" in the system language, which a translated
	// label may not.
	dialog.AddButton(request.cancel).SetAsCancel().OnClick(func() { response <- false })
	accept := dialog.AddButton(request.accept).OnClick(func() { response <- true })
	var destructive *application.Button
	if request.destructive {
		destructive = accept
	}
	d.show(dialog, destructive)
	select {
	case accepted := <-response:
		return accepted, nil
	case <-ctx.Done():
		return false, ctx.Err()
	}
}
