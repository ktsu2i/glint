package app

import (
	"context"
	"fmt"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// browser opens links outside Glint, in the user's default app for them.
type browser interface {
	openURL(ctx context.Context, url string) error
}

var _ browser = wailsBrowser{}

type wailsBrowser struct {
	open func(url string) error
}

func newWailsBrowser(desktop *application.App) wailsBrowser {
	if desktop == nil {
		return wailsBrowser{open: func(string) error { return errNotReady }}
	}
	return wailsBrowser{open: desktop.Browser.OpenURL}
}

func (b wailsBrowser) openURL(ctx context.Context, url string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := b.open(url); err != nil {
		return fmt.Errorf("open link: %w", err)
	}
	return nil
}
