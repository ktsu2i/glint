package main_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"testing/synctest"
	"time"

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

func TestHostCommandsOverHTTP(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	h, _ := actionHost()
	shutdown := make(chan struct{}, 1)
	handler := h.Handler(func(string, ...any) {}, func() { shutdown <- struct{}{} })

	request := httptest.NewRequestWithContext(ctx, http.MethodPost, "/command", strings.NewReader("not JSON"))
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	assert.Equal(t, "application/json", recorder.Header().Get("Content-Type"))
	assert.JSONEq(t, `{"ok":false,"output":"malformed command"}`, recorder.Body.String())

	_, err := verify.SendToHost(ctx, p, "console", nil)
	assert.ErrorIs(t, err, verify.ErrNotRunning)

	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	state := verify.Instance{HostPID: os.Getpid(), HostPort: serverPort(t, server)}
	require.NoError(t, verify.WriteInstance(p, state))

	h.AddConsole("warning")
	out, err := verify.SendToHost(ctx, p, "console", nil)
	require.NoError(t, err)
	assert.Equal(t, "warning", out)
	require.NoError(t, verify.NewVerifier().Run(ctx, []string{"console"}))
	_, err = verify.SendToHost(ctx, p, "unknown", []string{})
	assert.ErrorContains(t, err, "unknown command")
	out, err = verify.SendToHost(ctx, p, "shutdown", nil)
	require.NoError(t, err)
	assert.Equal(t, "shutting down", out)
	select {
	case <-shutdown:
	case <-time.After(time.Second):
		require.Fail(t, "shutdown callback was not invoked")
	}

	state.HostPort = -1
	require.NoError(t, verify.WriteInstance(p, state))
	_, err = verify.SendToHost(ctx, p, "console", nil)
	assert.ErrorContains(t, err, "build the request")

	state.HostPort = 0
	require.NoError(t, verify.WriteInstance(p, state))
	_, err = verify.SendToHost(ctx, p, "console", nil)
	assert.ErrorContains(t, err, "reach the host")

	server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("not JSON"))
	}))
	t.Cleanup(server.Close)
	state.HostPort = serverPort(t, server)
	require.NoError(t, verify.WriteInstance(p, state))
	_, err = verify.SendToHost(ctx, p, "console", nil)
	assert.ErrorContains(t, err, "read the host reply")
}

type testBrowserType struct {
	playwright.BrowserType
	b *testBrowser
}

func (b testBrowserType) Launch(...playwright.BrowserTypeLaunchOptions) (playwright.Browser, error) {
	return b.b, b.b.actions.call("launch", "webkit")
}

type testBrowser struct {
	playwright.Browser
	actions *browserActions
}

func (b *testBrowser) NewContext(options ...playwright.BrowserNewContextOptions) (playwright.BrowserContext, error) {
	return testBrowserContext{actions: b.actions}, b.actions.call("browser-context", *options[0].Locale)
}

func (b *testBrowser) Close(...playwright.BrowserCloseOptions) error {
	return b.actions.call("close-browser", "")
}

type testBrowserContext struct {
	playwright.BrowserContext
	actions *browserActions
}

func (c testBrowserContext) NewPage() (playwright.Page, error) {
	return testPage{a: c.actions}, c.actions.call("page", "")
}

func (c testBrowserContext) SetDefaultTimeout(float64) {
	_ = c.actions.call("timeout", "")
}

type testConsoleMessage struct {
	playwright.ConsoleMessage
}

func (testConsoleMessage) Type() string { return "warning" }

func (testConsoleMessage) Text() string { return "from WebKit" }

func (p testPage) OnConsole(callback func(playwright.ConsoleMessage)) {
	callback(testConsoleMessage{})
}

func (p testPage) OnPageError(callback func(error)) {
	callback(errors.New("script error"))
}

func fakeHostRuntime(failure string) (verify.Verifier, *browserActions) {
	v := verify.NewVerifier()
	actions := &browserActions{fail: failure}
	v.SetStartApp(func(h *verify.Host, _ context.Context) error {
		exited := make(chan struct{})
		close(exited)
		h.SetApp(verify.NewAppProcess(exited))
		return actions.call("start-app", "")
	})
	v.SetRunDriver(func(...*playwright.RunOptions) (*playwright.Playwright, error) {
		pw := &playwright.Playwright{WebKit: testBrowserType{b: &testBrowser{actions: actions}}}
		return pw, actions.call("driver", "")
	})
	v.SetStopDriver(func(*playwright.Playwright) error { return actions.call("stop-driver", "") })
	return v, actions
}

func TestHostStartupReportsStageFailures(t *testing.T) {
	for _, test := range []struct {
		stage string
		want  string
	}{
		{"start-app", "browser action failed"},
		{"driver", "start Playwright"},
		{"launch", "launch WebKit"},
		{"browser-context", "create the browser context"},
		{"page", "open a page"},
		{"goto", "open the app"},
	} {
		t.Run(test.stage, func(t *testing.T) {
			p := testPaths(t)
			v, _ := fakeHostRuntime(test.stage)
			err := v.RunHost(t.Context(), p)
			assert.ErrorContains(t, err, test.want)
			log, err := os.ReadFile(p.HostLog())
			require.NoError(t, err)
			assert.Contains(t, string(log), "failed:")
		})
	}
}

func TestHostStartupReportsListenerAndStateFailures(t *testing.T) {
	p := testPaths(t)
	v, _ := fakeHostRuntime("")
	listen := v.Listen()
	failure := errors.New("listener unavailable")
	v.SetListen(func(context.Context, string, string) (net.Listener, error) { return nil, failure })
	err := v.RunHost(t.Context(), p)
	assert.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "find a free port")

	calls := 0
	v.SetListen(func(ctx context.Context, network, address string) (net.Listener, error) {
		calls++
		if calls == 2 {
			return nil, failure
		}
		return listen(ctx, network, address)
	})
	err = v.RunHost(t.Context(), p)
	assert.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "listen for commands")

	v.SetListen(listen)
	executable := v.Executable()
	v.SetExecutable(func() (string, error) { return "", failure })
	err = v.RunHost(t.Context(), p)
	assert.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "resolve the executable")

	v.SetExecutable(executable)
	require.NoError(t, os.Mkdir(p.File(), 0o700))
	assert.ErrorContains(t, v.RunHost(t.Context(), p), "write state")
}

func TestHostServesCommandsUntilShutdown(t *testing.T) {
	p := testPaths(t)
	v, actions := fakeHostRuntime("")
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		defer close(done)
		done <- v.RunHost(ctx, p)
	}()
	t.Cleanup(func() {
		cancel()
		select {
		case err := <-done:
			assert.NoError(t, err)
		case <-time.After(2 * time.Second):
		}
	})

	require.Eventually(t, func() bool {
		state, err := verify.ReadInstance(p)
		return err == nil && state != nil
	}, 2*time.Second, 5*time.Millisecond)
	out, err := verify.SendToHost(ctx, p, "console", nil)
	require.NoError(t, err)
	assert.Equal(t, "[warning] from WebKit\n[pageerror] script error", out)
	out, err = verify.SendToHost(ctx, p, "shutdown", nil)
	require.NoError(t, err)
	assert.Equal(t, "shutting down", out)

	select {
	case err := <-done:
		require.NoError(t, err)
	case <-time.After(2 * time.Second):
		require.Fail(t, "host did not stop")
	}
	assert.Contains(t, actions.calls, "close-browser:")
	assert.Contains(t, actions.calls, "stop-driver:")
	log, err := os.ReadFile(p.HostLog())
	require.NoError(t, err)
	assert.Contains(t, string(log), "shutdown")
}

func TestWaitForAppReportsAllStartupOutcomes(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ctx := t.Context()
		never := func() bool { return false }
		exited := make(chan struct{})
		close(exited)
		assert.ErrorContains(t, verify.WaitForApp(ctx, never, exited, time.Hour), "exited during startup")
		assert.ErrorContains(t, verify.WaitForApp(ctx, never, nil, time.Hour), "did not answer within 1h0m0s")
		cancelled, cancel := context.WithCancel(ctx)
		cancel()
		assert.ErrorIs(t, verify.WaitForApp(cancelled, never, nil, time.Hour), context.Canceled)

		asked := 0
		answers := func() bool {
			asked++
			return asked == 2
		}
		started := time.Now()
		require.NoError(t, verify.WaitForApp(ctx, answers, nil, time.Hour), "an app still starting is asked again")
		assert.Equal(t, 2, asked)
		assert.Equal(t, 200*time.Millisecond, time.Since(started))
	})
}

func TestRestartAppReportsProcessAndReloadErrors(t *testing.T) {
	p := testPaths(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	h, actions := actionHost()
	h.SetPaths(p)
	h.SetAppPort(serverPort(t, server))

	require.NoError(t, os.Mkdir(p.AppLog(), 0o700))
	assert.ErrorContains(t, h.StartApp(t.Context()), "open the app log")
	require.NoError(t, os.Remove(p.AppLog()))
	assert.ErrorContains(t, h.StartApp(t.Context()), "start the app")
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))

	writeScript(t, p.Binary(), "exec sleep 60")
	require.NoError(t, h.StartApp(t.Context()))
	t.Cleanup(func() { h.App().Stop() })
	first := h.App()
	out, err := h.Run(t.Context(), "restart-app", nil)
	require.NoError(t, err)
	assert.Equal(t, "app restarted on the same data", out)
	assert.NotSame(t, first, h.App())

	actions.fail = "reload"
	_, err = h.Run(t.Context(), "restart-app", nil)
	assert.ErrorIs(t, err, errBrowserAction)
	h.App().Stop()

	require.NoError(t, os.Remove(p.Binary()))
	_, err = h.Run(t.Context(), "restart-app", nil)
	assert.ErrorContains(t, err, "start the app")

	h.SetAppPort(0)
	writeScript(t, p.Binary(), "exit 1")
	assert.ErrorContains(t, h.StartApp(t.Context()), "exited during startup")
}

func TestStartAppPointsConfigAtTheInstance(t *testing.T) {
	state := t.TempDir()
	t.Setenv("GLINT_VERIFY_STATE", state)
	// A caller's XDG_CONFIG_HOME must not leak into the app and expose the real library.
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(t.TempDir(), "real-config"))
	p, err := verify.ResolvePaths()
	require.NoError(t, err)
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	env := filepath.Join(state, "env")
	writeScript(t, p.Binary(), `printf '%s\n%s\n' "$HOME" "$XDG_CONFIG_HOME" > "`+env+`"
exec sleep 60`)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	h := verify.NewHost(p, serverPort(t, server), "", nil)
	require.NoError(t, h.StartApp(t.Context()))
	t.Cleanup(func() { h.App().Stop() })

	var data []byte
	require.Eventually(t, func() bool {
		data, err = os.ReadFile(env)
		return err == nil && strings.Count(string(data), "\n") == 2
	}, 5*time.Second, 10*time.Millisecond)
	lines := strings.Split(strings.TrimSuffix(string(data), "\n"), "\n")
	assert.Equal(t, p.Home(), lines[0])
	assert.Equal(t, filepath.Dir(filepath.Dir(p.Database())), lines[1])
}

func TestStopAppForcesExitAfterTimeout(t *testing.T) {
	dir := t.TempDir()
	ready := filepath.Join(dir, "ready")
	var p verify.Paths
	p.SetState(dir)
	p.SetBinary(filepath.Join(dir, "app"))
	p.SetAppLog(filepath.Join(dir, "log"))
	t.Setenv("GLINT_VERIFY_TEST_READY", ready)
	writeScript(t, p.Binary(), `trap '' TERM
: > "$GLINT_VERIFY_TEST_READY"
exec sleep 60`)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	h := verify.NewHost(p, serverPort(t, server), "", nil)
	require.NoError(t, h.StartApp(t.Context()))
	t.Cleanup(func() { h.App().StopWithin(time.Millisecond) })
	require.Eventually(t, func() bool {
		_, err := os.Stat(ready)
		return err == nil
	}, time.Second, time.Millisecond)
	h.App().StopWithin(time.Millisecond)
	status, ok := h.App().ProcessState().Sys().(syscall.WaitStatus)
	require.True(t, ok)
	assert.Equal(t, syscall.SIGKILL, status.Signal())
}

func TestHostHandlerReportsFailuresAsJSON(t *testing.T) {
	h, _ := actionHost()
	handler := h.Handler(func(string, ...any) {}, func() {})
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/command", strings.NewReader(`{"name":"click","args":[]}`))
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, req)
	var reply verify.HostReply
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &reply))
	assert.False(t, reply.OK)
	assert.Contains(t, reply.Output, "usage: click")
}

func TestRoleSelector(t *testing.T) {
	assert.Equal(t, `role=button[name="Add Book"s]`, verify.RoleSelector("button", "Add Book"))
	assert.Equal(t, `role=button[name="Say \"hi\""s]`, verify.RoleSelector("button", `Say "hi"`))
	assert.Equal(t, `role=button[name=/Continue .+/]`, verify.RoleSelector("button", "/Continue .+/"))
	assert.Equal(t, `role=button[name=/continue/i]`, verify.RoleSelector("button", "/continue/i"))
}
