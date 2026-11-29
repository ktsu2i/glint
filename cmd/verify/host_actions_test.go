package main_test

import (
	"errors"
	"fmt"
	"path/filepath"
	"testing"
	"testing/synctest"

	"github.com/mxschmitt/playwright-go"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	verify "github.com/ktsu2i/glint/cmd/verify"
)

type browserActions struct {
	fail   string
	calls  []string
	url    string
	value  any
	rect   *playwright.Rect
	frames []playwright.Frame
	main   playwright.Frame
}

var errBrowserAction = errors.New("browser action failed")

func (a *browserActions) call(name, value string) error {
	a.calls = append(a.calls, name+":"+value)
	if a.fail == name {
		return errBrowserAction
	}
	return nil
}

type testPage struct {
	playwright.Page
	a *browserActions
}

func (p testPage) Goto(url string, _ ...playwright.PageGotoOptions) (playwright.Response, error) {
	p.a.url = url
	return nil, p.a.call("goto", url)
}

func (p testPage) Reload(...playwright.PageReloadOptions) (playwright.Response, error) {
	return nil, p.a.call("reload", "")
}

func (p testPage) URL() string { return p.a.url }

func (p testPage) Locator(selector string, _ ...playwright.PageLocatorOptions) playwright.Locator {
	return testLocator{a: p.a, selector: selector}
}

func (p testPage) Evaluate(expression string, _ ...any) (any, error) {
	return p.a.value, p.a.call("evaluate", expression)
}

func (p testPage) Screenshot(options ...playwright.PageScreenshotOptions) ([]byte, error) {
	return nil, p.a.call("screenshot", *options[0].Path)
}

func (p testPage) EmulateMedia(options ...playwright.PageEmulateMediaOptions) error {
	return p.a.call("emulate", string(*options[0].ColorScheme))
}

func (p testPage) Keyboard() playwright.Keyboard { return testKeyboard{a: p.a} }
func (p testPage) Mouse() playwright.Mouse       { return testMouse{a: p.a} }
func (p testPage) Frames() []playwright.Frame    { return p.a.frames }
func (p testPage) MainFrame() playwright.Frame   { return p.a.main }

type testFrame struct {
	playwright.Frame
	a   *browserActions
	url string
}

func (f *testFrame) URL() string { return f.url }

func (f *testFrame) Locator(selector string, _ ...playwright.FrameLocatorOptions) playwright.Locator {
	return testLocator{a: f.a, selector: "frame:" + selector}
}

func (f *testFrame) Evaluate(expression string, _ ...any) (any, error) {
	return f.a.value, f.a.call("frame-evaluate", expression)
}

type locatorAPI = playwright.Locator

type testLocator struct {
	locatorAPI
	a        *browserActions
	selector string
}

func (l testLocator) First() playwright.Locator { return l }

func (l testLocator) Click(options ...playwright.LocatorClickOptions) error {
	name := "click"
	if len(options) > 0 && options[0].Button == playwright.MouseButtonRight {
		name = "right-click"
	}
	return l.a.call(name, l.selector)
}

func (l testLocator) Hover(...playwright.LocatorHoverOptions) error {
	return l.a.call("hover", l.selector)
}

func (l testLocator) AriaSnapshot(...playwright.LocatorAriaSnapshotOptions) (string, error) {
	return "accessible", l.a.call("snapshot", l.selector)
}

func (l testLocator) WaitFor(options ...playwright.LocatorWaitForOptions) error {
	if len(options) > 0 {
		return l.a.call("wait", l.selector+":"+string(*options[0].State))
	}
	return l.a.call("wait-box", l.selector)
}

func (l testLocator) BoundingBox(...playwright.LocatorBoundingBoxOptions) (*playwright.Rect, error) {
	return l.a.rect, l.a.call("bounds", l.selector)
}

type testMouse struct {
	playwright.Mouse
	a *browserActions
}

func (m testMouse) Click(x, y float64, _ ...playwright.MouseClickOptions) error {
	return m.a.call("mouse-click", fmt.Sprintf("%g,%g", x, y))
}

func (m testMouse) Move(x, y float64, options ...playwright.MouseMoveOptions) error {
	action := "move"
	if len(options) > 0 {
		action = "drag"
	}
	return m.a.call(action, fmt.Sprintf("%g,%g", x, y))
}

func (m testMouse) Down(...playwright.MouseDownOptions) error { return m.a.call("down", "") }
func (m testMouse) Up(...playwright.MouseUpOptions) error     { return m.a.call("up", "") }

type testKeyboard struct {
	playwright.Keyboard
	a *browserActions
}

func (k testKeyboard) Press(key string, _ ...playwright.KeyboardPressOptions) error {
	return k.a.call("press", key)
}

func (k testKeyboard) Type(text string, _ ...playwright.KeyboardTypeOptions) error {
	return k.a.call("type", text)
}

func TestBrowserCommands(t *testing.T) {
	dir := t.TempDir()
	t.Chdir(dir)
	for _, test := range []struct {
		command string
		args    []string
		output  string
		calls   []string
	}{
		{"open", nil, "http://localhost/", []string{"goto:http://localhost/"}},
		{"open", []string{"/#settings"}, "http://localhost/#settings", []string{"goto:http://localhost/#settings"}},
		{"reload", nil, "http://localhost/start", []string{"reload:"}},
		{"click", []string{"button", "Open", "Book"}, `clicked button "Open Book"`, []string{`click:role=button[name="Open Book"s]`}},
		{"click-css", []string{"--in-book", "p"}, "clicked p", []string{"click:frame:p"}},
		{"right-click", []string{"p"}, "right-clicked p", []string{"right-click:p"}},
		{"mouse-click", []string{"p"}, "clicked the center of p", []string{"wait-box:p", "bounds:p", "mouse-click:30,30"}},
		{"press", []string{"ArrowRight"}, "pressed ArrowRight", []string{"press:ArrowRight"}},
		{"type", []string{"two", "words"}, "typed", []string{"type:two words"}},
		{"hover", []string{"p"}, "hovering p", []string{"hover:p"}},
		{"select-text", []string{"p"}, `"selected"`, []string{
			"wait-box:p", "bounds:p", "move:11,30", "down:", "drag:49,30", "up:",
			"evaluate:() => globalThis.getSelection()?.toString() ?? ''",
		}},
		{"snapshot", nil, "accessible", []string{"snapshot:body"}},
		{"screenshot", nil, filepath.Join(dir, "glint.png"), []string{"screenshot:" + filepath.Join(dir, "glint.png")}},
		{"wait", []string{"p"}, "p is visible", []string{"wait:p:visible"}},
		{"wait", []string{"p", "hidden"}, "p is hidden", []string{"wait:p:hidden"}},
		{"eval", []string{"--in-book", "1", "+", "1"}, `"selected"`, []string{"frame-evaluate:1 + 1"}},
		{"console", nil, "(no console messages)", nil},
		{"color-scheme", []string{"dark"}, "the OS color scheme is now dark", []string{"emulate:dark"}},
	} {
		t.Run(test.command, func(t *testing.T) {
			h, actions := actionHost()
			output, err := h.Run(t.Context(), test.command, test.args)
			require.NoError(t, err)
			assert.Equal(t, test.output, output)
			assert.Equal(t, test.calls, actions.calls)
		})
	}

	h, _ := actionHost()
	h.AddConsole("[warning] first")
	h.AddConsole("[pageerror] second")
	output, err := h.Run(t.Context(), "console", nil)
	require.NoError(t, err)
	assert.Equal(t, "[warning] first\n[pageerror] second", output)
	output, err = h.Run(t.Context(), "console", nil)
	require.NoError(t, err)
	assert.Equal(t, "(no console messages)", output)
}

func actionHost() (*verify.Host, *browserActions) {
	actions := &browserActions{
		url: "http://localhost/start", value: "selected",
		rect: &playwright.Rect{X: 10, Y: 20, Width: 40, Height: 20},
	}
	main := &testFrame{a: actions, url: actions.url}
	actions.main = main
	actions.frames = []playwright.Frame{main, &testFrame{a: actions, url: "blob:http://localhost/chapter"}}
	return verify.NewHost(verify.Paths{}, 0, "http://localhost", testPage{a: actions}), actions
}

func TestBrowserCommandsReportActionFailures(t *testing.T) {
	for _, test := range []struct {
		command string
		args    []string
		fail    string
	}{
		{"open", nil, "goto"}, {"reload", nil, "reload"}, {"click", []string{"button", "Open"}, "click"},
		{"click-css", []string{"p"}, "click"}, {"right-click", []string{"p"}, "right-click"},
		{"mouse-click", []string{"p"}, "wait-box"}, {"mouse-click", []string{"p"}, "bounds"},
		{"mouse-click", []string{"p"}, "mouse-click"}, {"press", []string{"Escape"}, "press"},
		{"type", []string{"text"}, "type"}, {"hover", []string{"p"}, "hover"},
		{"screenshot", []string{"/tmp/glint.png"}, "screenshot"}, {"wait", []string{"p"}, "wait"},
		{"eval", []string{"1"}, "evaluate"}, {"color-scheme", []string{"light"}, "emulate"},
		{"select-text", []string{"p"}, "wait-box"}, {"select-text", []string{"p"}, "move"},
		{"select-text", []string{"p"}, "down"}, {"select-text", []string{"p"}, "drag"},
		{"select-text", []string{"p"}, "up"}, {"select-text", []string{"p"}, "evaluate"},
	} {
		t.Run(test.command+"/"+test.fail, func(t *testing.T) {
			h, actions := actionHost()
			actions.fail = test.fail
			_, err := h.Run(t.Context(), test.command, test.args)
			assert.ErrorIs(t, err, errBrowserAction)
		})
	}
}

func TestBrowserCommandsValidateInputs(t *testing.T) {
	h, actions := actionHost()
	for _, test := range []struct {
		command string
		args    []string
		want    string
	}{
		{"click", nil, "usage: click"},
		{"click", []string{"--in-book"}, "does not take --in-book"},
		{"wait", []string{"p", "unknown"}, "state must be visible"},
		{"color-scheme", nil, "usage: color-scheme"},
		{"wrong", nil, "unknown command"},
	} {
		_, err := h.Run(t.Context(), test.command, test.args)
		assert.ErrorContains(t, err, test.want)
	}

	actions.rect = nil
	_, err := h.Run(t.Context(), "mouse-click", []string{"p"})
	assert.ErrorContains(t, err, "has no box")
	actions.value = make(chan int)
	_, err = h.Run(t.Context(), "eval", []string{"something"})
	assert.ErrorContains(t, err, "unsupported type")

	synctest.Test(t, func(t *testing.T) {
		actions.frames = []playwright.Frame{actions.main, &testFrame{a: actions, url: "about:blank"}}
		_, err := h.Run(t.Context(), "click-css", []string{"--in-book", "p"})
		assert.ErrorContains(t, err, "no EPUB section is open")
		assert.ErrorContains(t, err, "about:blank")
	})
}
