package main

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
	"syscall"
	"testing"
	"time"

	"github.com/mxschmitt/playwright-go"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestHostCommandsOverHTTP(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	h, _ := actionHost()
	shutdown := make(chan struct{}, 1)
	handler := h.handler(func(string, ...any) {}, func() { shutdown <- struct{}{} })

	request := httptest.NewRequestWithContext(ctx, http.MethodPost, "/command", strings.NewReader("not JSON"))
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	assert.Equal(t, "application/json", recorder.Header().Get("Content-Type"))
	assert.JSONEq(t, `{"ok":false,"output":"malformed command"}`, recorder.Body.String())

	_, err := sendToHost(ctx, p, "console", nil)
	assert.ErrorIs(t, err, errNotRunning)

	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	state := instance{HostPID: os.Getpid(), HostPort: serverPort(t, server)}
	require.NoError(t, writeInstance(p, state))

	h.console.add("warning")
	out, err := sendToHost(ctx, p, "console", nil)
	require.NoError(t, err)
	assert.Equal(t, "warning", out)
	require.NoError(t, newVerifier().run(ctx, []string{"console"}))
	_, err = sendToHost(ctx, p, "unknown", []string{})
	assert.ErrorContains(t, err, "unknown command")
	out, err = sendToHost(ctx, p, "shutdown", nil)
	require.NoError(t, err)
	assert.Equal(t, "shutting down", out)
	select {
	case <-shutdown:
	case <-time.After(time.Second):
		require.Fail(t, "shutdown callback was not invoked")
	}

	state.HostPort = -1
	require.NoError(t, writeInstance(p, state))
	_, err = sendToHost(ctx, p, "console", nil)
	assert.ErrorContains(t, err, "build the request")

	state.HostPort = 0
	require.NoError(t, writeInstance(p, state))
	_, err = sendToHost(ctx, p, "console", nil)
	assert.ErrorContains(t, err, "reach the host")

	server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("not JSON"))
	}))
	t.Cleanup(server.Close)
	state.HostPort = serverPort(t, server)
	require.NoError(t, writeInstance(p, state))
	_, err = sendToHost(ctx, p, "console", nil)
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

func fakeHostRuntime(failure string) (verifier, *browserActions) {
	v := newVerifier()
	actions := &browserActions{fail: failure}
	v.startApp = func(h *host, _ context.Context) error {
		exited := make(chan struct{})
		close(exited)
		h.app = &appProcess{exited: exited}
		return actions.call("start-app", "")
	}
	v.runDriver = func(...*playwright.RunOptions) (*playwright.Playwright, error) {
		pw := &playwright.Playwright{WebKit: testBrowserType{b: &testBrowser{actions: actions}}}
		return pw, actions.call("driver", "")
	}
	v.stopDriver = func(*playwright.Playwright) error { return actions.call("stop-driver", "") }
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
			err := v.runHost(t.Context(), p)
			assert.ErrorContains(t, err, test.want)
			log, err := os.ReadFile(p.hostLog)
			require.NoError(t, err)
			assert.Contains(t, string(log), "failed:")
		})
	}
}

func TestHostStartupReportsListenerAndStateFailures(t *testing.T) {
	p := testPaths(t)
	v, _ := fakeHostRuntime("")
	listen := v.listen
	failure := errors.New("listener unavailable")
	v.listen = func(context.Context, string, string) (net.Listener, error) { return nil, failure }
	err := v.runHost(t.Context(), p)
	assert.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "find a free port")

	calls := 0
	v.listen = func(ctx context.Context, network, address string) (net.Listener, error) {
		calls++
		if calls == 2 {
			return nil, failure
		}
		return listen(ctx, network, address)
	}
	err = v.runHost(t.Context(), p)
	assert.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "listen for commands")

	v.listen = listen
	executable := v.executable
	v.executable = func() (string, error) { return "", failure }
	err = v.runHost(t.Context(), p)
	assert.ErrorIs(t, err, failure)
	assert.ErrorContains(t, err, "resolve the executable")

	v.executable = executable
	require.NoError(t, os.Mkdir(p.file, 0o700))
	assert.ErrorContains(t, v.runHost(t.Context(), p), "write state")
}

func TestHostServesCommandsUntilShutdown(t *testing.T) {
	p := testPaths(t)
	v, actions := fakeHostRuntime("")
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		defer close(done)
		done <- v.runHost(ctx, p)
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
		state, err := readInstance(p)
		return err == nil && state != nil
	}, 2*time.Second, 5*time.Millisecond)
	out, err := sendToHost(ctx, p, "console", nil)
	require.NoError(t, err)
	assert.Equal(t, "[warning] from WebKit\n[pageerror] script error", out)
	out, err = sendToHost(ctx, p, "shutdown", nil)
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
	log, err := os.ReadFile(p.hostLog)
	require.NoError(t, err)
	assert.Contains(t, string(log), "shutdown")
}

func TestWaitForAppReportsAllStartupOutcomes(t *testing.T) {
	ctx := t.Context()
	exited := make(chan struct{})
	close(exited)
	assert.ErrorContains(t, waitForApp(ctx, 0, exited, time.Hour), "exited during startup")
	assert.ErrorContains(t, waitForApp(ctx, 0, nil, time.Millisecond), "did not answer within")
	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	assert.ErrorIs(t, waitForApp(cancelled, 0, nil, time.Hour), context.Canceled)
}

func TestRestartAppReportsProcessAndReloadErrors(t *testing.T) {
	p := testPaths(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	h, actions := actionHost()
	h.paths = p
	h.appPort = serverPort(t, server)

	require.NoError(t, os.Mkdir(p.appLog, 0o700))
	assert.ErrorContains(t, h.startApp(t.Context()), "open the app log")
	require.NoError(t, os.Remove(p.appLog))
	assert.ErrorContains(t, h.startApp(t.Context()), "start the app")
	require.NoError(t, os.MkdirAll(filepath.Dir(p.binary), 0o700))

	writeScript(t, p.binary, "exec sleep 60")
	require.NoError(t, h.startApp(t.Context()))
	t.Cleanup(func() { h.app.stop() })
	first := h.app
	out, err := h.run(t.Context(), "restart-app", nil)
	require.NoError(t, err)
	assert.Equal(t, "app restarted on the same data", out)
	assert.NotSame(t, first, h.app)

	actions.fail = "reload"
	_, err = h.run(t.Context(), "restart-app", nil)
	assert.ErrorIs(t, err, errBrowserAction)
	h.app.stop()

	require.NoError(t, os.Remove(p.binary))
	_, err = h.run(t.Context(), "restart-app", nil)
	assert.ErrorContains(t, err, "start the app")

	h.appPort = 0
	writeScript(t, p.binary, "exit 1")
	assert.ErrorContains(t, h.startApp(t.Context()), "exited during startup")
}

func TestStopAppForcesExitAfterTimeout(t *testing.T) {
	dir := t.TempDir()
	ready := filepath.Join(dir, "ready")
	p := paths{state: dir, binary: filepath.Join(dir, "app"), appLog: filepath.Join(dir, "log")}
	t.Setenv("GLINT_VERIFY_TEST_READY", ready)
	writeScript(t, p.binary, `trap '' TERM
: > "$GLINT_VERIFY_TEST_READY"
exec sleep 60`)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	h := &host{paths: p, appPort: serverPort(t, server)}
	require.NoError(t, h.startApp(t.Context()))
	t.Cleanup(func() { h.app.stopWithin(time.Millisecond) })
	require.Eventually(t, func() bool {
		_, err := os.Stat(ready)
		return err == nil
	}, time.Second, time.Millisecond)
	h.app.stopWithin(time.Millisecond)
	status, ok := h.app.cmd.ProcessState.Sys().(syscall.WaitStatus)
	require.True(t, ok)
	assert.Equal(t, syscall.SIGKILL, status.Signal())
}

func TestHostHandlerReportsFailuresAsJSON(t *testing.T) {
	h, _ := actionHost()
	handler := h.handler(func(string, ...any) {}, func() {})
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "/command", strings.NewReader(`{"name":"click","args":[]}`))
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, req)
	var reply hostReply
	require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &reply))
	assert.False(t, reply.OK)
	assert.Contains(t, reply.Output, "usage: click")
}
