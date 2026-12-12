package main_test

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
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

func writeScript(t *testing.T, path, content string) {
	t.Helper()
	require.NoError(t, os.WriteFile(path, []byte("#!/bin/sh\n"+content+"\n"), 0o700))
}

func fakeBuildTools(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	log := filepath.Join(dir, "calls")
	t.Setenv("GLINT_VERIFY_TEST_BUILD_LOG", log)
	t.Setenv("PATH", dir+string(os.PathListSeparator)+os.Getenv("PATH"))
	writeScript(t, filepath.Join(dir, "go"), `printf 'go %s\n' "$*" >> "$GLINT_VERIFY_TEST_BUILD_LOG"
if [ "$1" = build ]; then
	printf 'dummy binary\n' > "$5"
fi`)
	writeScript(t, filepath.Join(dir, "pnpm"), `printf 'pnpm %s\n' "$*" >> "$GLINT_VERIFY_TEST_BUILD_LOG"`)
	return log
}

func TestVerifyBuildRunsStagesAndReportsFailures(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	log := fakeBuildTools(t)
	require.NoError(t, verify.Build(ctx, p))
	assert.FileExists(t, p.Binary())
	data, err := os.ReadFile(log)
	require.NoError(t, err)
	assert.Equal(t, "go tool wails3 generate bindings -ts -i\npnpm --dir frontend run build\ngo build -tags server verify -o "+p.Binary()+" .\n", string(data))

	tools := filepath.Dir(log)
	writeScript(t, filepath.Join(tools, "pnpm"), "echo bundler-failed\nexit 1")
	err = verify.Build(ctx, p)
	assert.ErrorContains(t, err, "building the frontend")
	assert.ErrorContains(t, err, "bundler-failed")

	p.SetBinary(filepath.Join(log, "app"))
	assert.ErrorContains(t, verify.Build(ctx, p), "create the binary directory")
}

func TestVerifierDispatchesCommands(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	v := verify.NewVerifier()
	installErr := errors.New("installation failed")
	v.SetInstall(func(options ...*playwright.RunOptions) error {
		require.Len(t, options, 1)
		assert.Equal(t, []string{"webkit"}, options[0].Browsers)
		return nil
	})
	require.NoError(t, v.Run(ctx, nil))
	require.NoError(t, v.Run(ctx, []string{"install"}))
	v.SetInstall(func(...*playwright.RunOptions) error { return installErr })
	assert.ErrorIs(t, v.Run(ctx, []string{"install"}), installErr)

	fakeBuildTools(t)
	require.NoError(t, v.Run(ctx, []string{"build"}))
	require.NoError(t, v.Run(ctx, []string{"info"}))
	require.NoError(t, v.Run(ctx, []string{"doctor"}))
	require.NoError(t, v.Run(ctx, []string{"dialog", "last"}))
	require.NoError(t, v.Run(ctx, []string{"stop"}))
	assert.ErrorIs(t, v.Run(ctx, []string{"sql", "select 1"}), verify.ErrNotRunning)
	assert.ErrorIs(t, v.Run(ctx, []string{"mcp", "list_books"}), verify.ErrNotRunning)
	assert.ErrorIs(t, v.Run(ctx, []string{"logs"}), verify.ErrNotRunning)
	assert.ErrorContains(t, v.Run(ctx, []string{"start", "--wrong"}), "unknown flag")
	assert.ErrorContains(t, v.Run(ctx, []string{"wrong"}), "unknown command")
	assert.ErrorIs(t, v.Run(ctx, []string{"console"}), verify.ErrNotRunning)

	require.NoError(t, os.Mkdir(p.HostLog(), 0o700))
	assert.ErrorContains(t, v.Run(ctx, []string{verify.HostCommand}), "open the host log")

	t.Chdir(t.TempDir())
	assert.ErrorContains(t, v.Run(ctx, []string{"info"}), "inside the Glint repository")
}

func TestVerifyMainHelpAndErrorExit(t *testing.T) {
	args := os.Args
	t.Cleanup(func() { os.Args = args })
	os.Args = []string{"verify", "--help"}
	verify.Main()

	code := 0
	verify.RunCLI([]string{"unknown"}, func(status int) { code = status })
	assert.Equal(t, 1, code)
}

func TestStartChecksStateAndBuild(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	v := verify.NewVerifier()
	assert.ErrorContains(t, v.Start(ctx, p, []string{"--skip-build"}), "the binary is not built")

	require.NoError(t, verify.WriteInstance(p, verify.Instance{HostPID: os.Getpid()}))
	assert.ErrorContains(t, v.Start(ctx, p, nil), "already running")
	require.NoError(t, os.Remove(p.File()))
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	require.NoError(t, os.Symlink(p.Binary(), p.Binary()))
	_, err := verify.StaleReason(p)
	assert.ErrorContains(t, err, "stat the binary")
	assert.ErrorContains(t, v.Start(ctx, p, nil), "stat the binary")
	assert.ErrorContains(t, verify.Doctor(ctx, p), "stat the binary")
	require.NoError(t, os.Remove(p.Binary()))

	tools := filepath.Dir(fakeBuildTools(t))
	writeScript(t, filepath.Join(tools, "go"), "exit 1")
	assert.ErrorContains(t, v.Start(ctx, p, nil), "generating bindings")
	require.NoError(t, os.WriteFile(p.Binary(), nil, 0o600))

	noExec := errors.New("no executable")
	v.SetExecutable(func() (string, error) { return "", noExec })
	assert.ErrorIs(t, v.Start(ctx, p, []string{"--skip-build"}), noExec)
	v.SetExecutable(func() (string, error) { return filepath.Join(p.State(), "missing"), nil })
	assert.ErrorContains(t, v.Start(ctx, p, []string{"--skip-build"}), "start the host")
}

func TestStartWaitsForDetachedHost(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	v := verify.NewVerifier()
	fakeBuildTools(t)
	path := filepath.Join(p.State(), "host")
	writeScript(t, path, `printf '{"hostPid":%s,"hostPort":12345,"appPort":23456}\n' "$$" > "$GLINT_VERIFY_TEST_STATE_FILE.tmp"
mv "$GLINT_VERIFY_TEST_STATE_FILE.tmp" "$GLINT_VERIFY_TEST_STATE_FILE"
exec sleep 1`)
	t.Setenv("GLINT_VERIFY_TEST_STATE_FILE", p.File())
	v.SetExecutable(func() (string, error) { return path, nil })
	require.NoError(t, v.Start(ctx, p, nil))
	state, err := verify.ReadInstance(p)
	require.NoError(t, err)
	require.NotNil(t, state)
	assert.Equal(t, 12345, state.HostPort)
	require.NoError(t, verify.PrintInfo(p))
	assert.FileExists(t, p.Binary())
}

func TestWaitForHostReportsFailureAndCancellation(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	exited := make(chan struct{})
	close(exited)
	assert.ErrorContains(t, verify.WaitForHost(ctx, p, exited, time.Hour), "exited before it was ready")

	require.NoError(t, os.WriteFile(p.HostLog(), []byte("Executable doesn't exist"), 0o600))
	err := verify.WaitForHost(ctx, p, exited, time.Hour)
	assert.ErrorContains(t, err, "Executable doesn't exist")
	assert.ErrorContains(t, err, "go tool verify install")
	assert.ErrorContains(t, verify.WaitForHost(ctx, p, nil, time.Millisecond), "not ready within 1ms")

	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	assert.ErrorIs(t, verify.WaitForHost(cancelled, p, nil, time.Hour), context.Canceled)

	require.NoError(t, os.WriteFile(p.File(), []byte("bad state"), 0o600))
	assert.ErrorContains(t, verify.WaitForHost(ctx, p, nil, time.Hour), "is not a go tool verify state")
}

func TestWaitForHostPollsUntilTheStateAppears(t *testing.T) {
	p := testPaths(t)
	synctest.Test(t, func(t *testing.T) {
		go func() {
			// Write the state after the first poll so the wait has to poll again.
			time.Sleep(100 * time.Millisecond)
			assert.NoError(t, verify.WriteInstance(p, verify.Instance{HostPID: os.Getpid(), HostPort: 12345}))
		}()
		require.NoError(t, verify.WaitForHost(t.Context(), p, nil, time.Hour))
	})
}

func TestScanSourcesReportsInaccessibleRoot(t *testing.T) {
	p := testPaths(t)
	p.SetRepo(filepath.Join(t.TempDir(), strings.Repeat("x", 256)))
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	require.NoError(t, os.WriteFile(p.Binary(), nil, 0o600))
	_, err := verify.StaleReason(p)
	assert.ErrorContains(t, err, "scan")
	assert.ErrorContains(t, verify.NewVerifier().Start(t.Context(), p, nil), "scan")
}

func serverPort(t *testing.T, server *httptest.Server) int {
	t.Helper()
	_, value, err := net.SplitHostPort(server.Listener.Addr().String())
	require.NoError(t, err)
	port, err := strconv.Atoi(value)
	require.NoError(t, err)
	return port
}

func TestDoctorChecksAppDriverAndDialogAnswers(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	require.NoError(t, os.WriteFile(p.Binary(), nil, 0o600))
	future := time.Now().Add(time.Hour)
	require.NoError(t, os.Chtimes(p.Binary(), future, future))
	require.NoError(t, verify.Doctor(ctx, p))

	require.NoError(t, verify.WriteInstance(p, verify.Instance{HostPID: 0}))
	require.NoError(t, verify.Doctor(ctx, p))

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	state := verify.Instance{HostPID: os.Getpid(), AppPort: serverPort(t, server), Executable: "old-executable"}
	require.NoError(t, verify.WriteInstance(p, state))
	require.NoError(t, os.MkdirAll(p.Dialogs(), 0o700))
	require.NoError(t, os.WriteFile(filepath.Join(p.Dialogs(), "confirm"), []byte("cancel"), 0o600))
	require.NoError(t, verify.Doctor(ctx, p))
	assert.True(t, verify.AppAnswers(ctx, state.AppPort))

	state.AppPort = -1
	require.NoError(t, verify.WriteInstance(p, state))
	require.NoError(t, verify.Doctor(ctx, p))
	assert.False(t, verify.AppAnswers(ctx, -1))
	assert.False(t, verify.AppAnswers(ctx, 0))
}

func runningProcess(t *testing.T, command string, args ...string) (*exec.Cmd, <-chan struct{}) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), command, args...)
	require.NoError(t, cmd.Start())
	exited := make(chan struct{})
	go func() {
		_ = cmd.Wait()
		close(exited)
	}()
	t.Cleanup(func() {
		_ = cmd.Process.Kill()
		<-exited
	})
	return cmd, exited
}

func TestStopSignalsHostAndRemovesState(t *testing.T) {
	p := testPaths(t)
	cmd, exited := runningProcess(t, "/bin/sleep", "60")
	require.NoError(t, verify.WriteInstance(p, verify.Instance{HostPID: cmd.Process.Pid}))
	require.NoError(t, os.MkdirAll(p.Home(), 0o700))
	require.NoError(t, verify.StopInstance(t.Context(), p))
	<-exited
	assert.NoFileExists(t, p.File())
	assert.NoDirExists(t, p.Home())
}

func TestStopForcesExitAfterTimeout(t *testing.T) {
	p := testPaths(t)
	ready := filepath.Join(p.State(), "ready")
	cmd, exited := runningProcess(t, "/bin/sh", "-c", `trap '' TERM; : > "$1"; exec sleep 60`, "sh", ready)
	require.Eventually(t, func() bool {
		_, err := os.Stat(ready)
		return err == nil
	}, time.Second, time.Millisecond)

	require.NoError(t, verify.WriteInstance(p, verify.Instance{HostPID: cmd.Process.Pid}))
	require.NoError(t, verify.StopInstanceWithin(t.Context(), p, time.Millisecond))
	<-exited
	status, ok := cmd.ProcessState.Sys().(syscall.WaitStatus)
	require.True(t, ok)
	assert.Equal(t, syscall.SIGKILL, status.Signal())
}

func TestCleanupAndRunDirectoryFailures(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	require.NoError(t, os.WriteFile(p.Binary(), nil, 0o600))

	p.SetHome(filepath.Join(p.State(), strings.Repeat("x", 256)))
	err := verify.RemoveRunData(p)
	assert.ErrorContains(t, err, "remove")
	assert.ErrorContains(t, verify.NewVerifier().Start(ctx, p, []string{"--skip-build"}), "remove")
	assert.ErrorContains(t, verify.StopInstance(ctx, p), "remove")

	p.SetHome(filepath.Join("/dev/fd", fmt.Sprintf("glint-test-%d", os.Getpid())))
	assert.ErrorContains(t, verify.NewVerifier().Start(ctx, p, []string{"--skip-build"}), "create")
}

func TestStaleReasonSkipsMissingSources(t *testing.T) {
	p := testPaths(t)
	p.SetRepo(t.TempDir())
	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	require.NoError(t, os.WriteFile(p.Binary(), nil, 0o600))
	reason, err := verify.StaleReason(p)
	require.NoError(t, err)
	assert.Empty(t, reason)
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

func TestStaleReason(t *testing.T) {
	p := testPaths(t)
	reason, err := verify.StaleReason(p)
	require.NoError(t, err)
	assert.Equal(t, "the binary is not built", reason)

	require.NoError(t, os.MkdirAll(filepath.Dir(p.Binary()), 0o700))
	require.NoError(t, os.WriteFile(p.Binary(), nil, 0o600))
	future := time.Now().Add(time.Hour)
	require.NoError(t, os.Chtimes(p.Binary(), future, future))
	reason, err = verify.StaleReason(p)
	require.NoError(t, err)
	assert.Empty(t, reason)

	past := time.Unix(0, 0)
	require.NoError(t, os.Chtimes(p.Binary(), past, past))
	reason, err = verify.StaleReason(p)
	require.NoError(t, err)
	assert.Equal(t, "main.go changed after the build", reason)
}
