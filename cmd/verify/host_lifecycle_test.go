package main_test

import (
	"context"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"syscall"
	"testing"
	"testing/synctest"
	"time"

	"github.com/mxschmitt/playwright-go"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	verify "github.com/ktsu2i/glint/cmd/verify"
)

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

func TestAppAnswersOnlyWhenTheAppIsReady(t *testing.T) {
	var status atomic.Int32
	status.Store(http.StatusServiceUnavailable)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(int(status.Load()))
	}))
	t.Cleanup(server.Close)
	port := serverPort(t, server)
	assert.False(t, verify.AppAnswers(t.Context(), port), "an app still starting does not answer")
	status.Store(http.StatusOK)
	assert.True(t, verify.AppAnswers(t.Context(), port))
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
