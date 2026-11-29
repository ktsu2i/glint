package app

import (
	"context"

	"github.com/wailsapp/wails/v3/pkg/application"
)

var (
	CoverContentType    = coverContentType
	ErrNotReady         = errNotReady
	ToBookmarkLocation  = toBookmarkLocation
	ToHighlightLocation = toHighlightLocation
)

// Confirmation mirrors confirmation for tests outside the package.
type Confirmation struct {
	Title   string
	Message string
	Accept  string
	Cancel  string
}

func (c Confirmation) internal() confirmation {
	return confirmation{title: c.Title, message: c.Message, accept: c.Accept, cancel: c.Cancel}
}

func exportConfirmation(c confirmation) Confirmation {
	return Confirmation{Title: c.title, Message: c.message, Accept: c.accept, Cancel: c.cancel}
}

// Dialogs mirrors dialogs so tests outside the package can fake or call it.
type Dialogs interface {
	ChooseBookFile(ctx context.Context, title string) (string, error)
	Confirm(ctx context.Context, request Confirmation) (bool, error)
}

type importedDialogs struct{ Dialogs }

func (d importedDialogs) chooseBookFile(ctx context.Context, title string) (string, error) {
	return d.ChooseBookFile(ctx, title)
}

func (d importedDialogs) confirm(ctx context.Context, request confirmation) (bool, error) {
	return d.Confirm(ctx, exportConfirmation(request))
}

type exportedDialogs struct{ dialogs }

func (d exportedDialogs) ChooseBookFile(ctx context.Context, title string) (string, error) {
	return d.chooseBookFile(ctx, title)
}

func (d exportedDialogs) Confirm(ctx context.Context, request Confirmation) (bool, error) {
	return d.confirm(ctx, request.internal())
}

func (s *BooksService) SetDialogs(d Dialogs) { s.dialogs = importedDialogs{d} }

func NewWailsDialogs(
	app *application.App,
	prompt func(*application.OpenFileDialogStruct) (string, error),
	show func(*application.MessageDialog),
) Dialogs {
	return exportedDialogs{wailsDialogs{app: app, prompt: prompt, show: show}}
}

// ClearContext drops the context received at startup.
func (b *base) ClearContext() { b.ctx = nil }

func (s *BooksService) BookError(err error) error { return s.bookError(err) }

func (s *MainWindowState) HasState() bool { return s.hasState }

func (w *SettingsWindow) Window() *application.WebviewWindow { return w.window }

func (w *SettingsWindow) OnClose(window *application.WebviewWindow) func(*application.WindowEvent) {
	return w.onClose(window)
}

func Text(ctx context.Context, english, japanese string) string {
	return localizer{}.text(ctx, english, japanese)
}
