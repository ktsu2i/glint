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

// NewAccentAppIconOn builds the app icon on a fake surface, as if Glint ran
// from executable.
func NewAccentAppIconOn(surface iconSurface, executable string) *AccentAppIcon {
	return newAccentAppIcon(surface, executable)
}

// SetExecutable replaces how the service finds the running binary.
func (s *SettingsService) SetExecutable(executable func() (string, error)) {
	s.executable = executable
}

type Confirmation struct {
	Title       string
	Message     string
	Accept      string
	Cancel      string
	Destructive bool
}

func (c Confirmation) internal() confirmation {
	return confirmation{
		title: c.Title, message: c.Message, accept: c.Accept, cancel: c.Cancel, destructive: c.Destructive,
	}
}

func exportConfirmation(c confirmation) Confirmation {
	return Confirmation{
		Title: c.title, Message: c.message, Accept: c.accept, Cancel: c.cancel, Destructive: c.destructive,
	}
}

type Dialogs interface {
	ChooseBookFile(ctx context.Context, title string) (string, error)
	ChooseBookFiles(ctx context.Context, title string) ([]string, error)
	Confirm(ctx context.Context, request Confirmation) (bool, error)
}

type importedDialogs struct{ Dialogs }

func (d importedDialogs) chooseBookFile(ctx context.Context, title string) (string, error) {
	return d.ChooseBookFile(ctx, title)
}

func (d importedDialogs) chooseBookFiles(ctx context.Context, title string) ([]string, error) {
	return d.ChooseBookFiles(ctx, title)
}

func (d importedDialogs) confirm(ctx context.Context, request confirmation) (bool, error) {
	return d.Confirm(ctx, exportConfirmation(request))
}

type exportedDialogs struct{ dialogs }

func (d exportedDialogs) ChooseBookFile(ctx context.Context, title string) (string, error) {
	return d.chooseBookFile(ctx, title)
}

func (d exportedDialogs) ChooseBookFiles(ctx context.Context, title string) ([]string, error) {
	return d.chooseBookFiles(ctx, title)
}

func (d exportedDialogs) Confirm(ctx context.Context, request Confirmation) (bool, error) {
	return d.confirm(ctx, request.internal())
}

func (s *BooksService) SetDialogs(d Dialogs) { s.dialogs = importedDialogs{d} }

func NewWailsDialogs(
	app *application.App,
	prompt func(*application.OpenFileDialogStruct) (string, error),
	promptMany func(*application.OpenFileDialogStruct) ([]string, error),
	show func(*application.MessageDialog, *application.Button),
) Dialogs {
	return exportedDialogs{wailsDialogs{app: app, prompt: prompt, promptMany: promptMany, show: show}}
}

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

type Browser interface {
	OpenURL(ctx context.Context, url string) error
}

type importedBrowser struct{ Browser }

func (b importedBrowser) openURL(ctx context.Context, url string) error { return b.OpenURL(ctx, url) }

type exportedBrowser struct{ browser }

func (b exportedBrowser) OpenURL(ctx context.Context, url string) error { return b.openURL(ctx, url) }

func (s *BooksService) SetBrowser(b Browser) { s.browser = importedBrowser{b} }

func NewWailsBrowser(open func(string) error) Browser {
	return exportedBrowser{wailsBrowser{open: open}}
}

func NewDesktopBrowser(desktop *application.App) Browser {
	return exportedBrowser{newWailsBrowser(desktop)}
}
