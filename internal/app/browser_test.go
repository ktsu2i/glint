package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/app"
)

type fakeBrowser struct {
	opened []string
	err    error
}

func (f *fakeBrowser) OpenURL(_ context.Context, url string) error {
	f.opened = append(f.opened, url)
	return f.err
}

func TestOpenLinkOpensWebAndEmailLinks(t *testing.T) {
	h := newHarness(t)
	browser := &fakeBrowser{}
	h.service.SetBrowser(browser)

	require.NoError(t, h.service.OpenLink(" https://example.com/docs "))
	require.NoError(t, h.service.OpenLink("mailto:reader@example.com"))
	assert.Equal(t, []string{"https://example.com/docs", "mailto:reader@example.com"}, browser.opened)
}

func TestOpenLinkRejectsOtherLinksInTheUserLanguage(t *testing.T) {
	h := newHarness(t)
	browser := &fakeBrowser{}
	h.service.SetBrowser(browser)

	err := h.service.OpenLink("file:///etc/passwd")
	require.EqualError(t, err, "Only web and email links can be opened.")
	h.useJapanese()
	err = h.service.OpenLink("javascript:alert(1)")
	require.EqualError(t, err, "開けるのは Web とメールのリンクだけです。")
	assert.Empty(t, browser.opened)
}

func TestOpenLinkReportsBrowserFailure(t *testing.T) {
	h := newHarness(t)
	failure := errors.New("no browser")
	h.service.SetBrowser(&fakeBrowser{err: failure})
	assert.ErrorIs(t, h.service.OpenLink("https://example.com"), failure)
}

func TestOpenLinkRequiresStartup(t *testing.T) {
	service := app.NewBooksService(nil, nil, nil, nil)
	assert.ErrorIs(t, service.OpenLink("https://example.com"), app.ErrNotReady)
}

func TestWailsBrowserOpensURL(t *testing.T) {
	var opened []string
	browser := app.NewWailsBrowser(func(url string) error {
		opened = append(opened, url)
		return nil
	})
	require.NoError(t, browser.OpenURL(t.Context(), "https://example.com"))
	assert.Equal(t, []string{"https://example.com"}, opened)
}

func TestWailsBrowserWrapsFailure(t *testing.T) {
	failure := errors.New("no browser")
	browser := app.NewWailsBrowser(func(string) error { return failure })
	assert.ErrorIs(t, browser.OpenURL(t.Context(), "https://example.com"), failure)
}

func TestWailsBrowserRejectsCancelledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	opened := false
	browser := app.NewWailsBrowser(func(string) error {
		opened = true
		return nil
	})
	assert.ErrorIs(t, browser.OpenURL(ctx, "https://example.com"), context.Canceled)
	assert.False(t, opened, "a cancelled request must not open the link")
}

func TestDesktopBrowserWithoutAppIsNotReady(t *testing.T) {
	assert.ErrorIs(t, app.NewDesktopBrowser(nil).OpenURL(t.Context(), "https://example.com"), app.ErrNotReady)
}
