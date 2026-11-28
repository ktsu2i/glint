package main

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
	"syscall"
	"testing"
	"time"

	"github.com/mxschmitt/playwright-go"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	require.NoError(t, build(ctx, p))
	assert.FileExists(t, p.binary)
	data, err := os.ReadFile(log)
	require.NoError(t, err)
	assert.Equal(t, "go tool wails3 generate bindings -ts -i\npnpm --dir frontend run build\ngo build -tags server verify -o "+p.binary+" .\n", string(data))

	tools := filepath.Dir(log)
	writeScript(t, filepath.Join(tools, "pnpm"), "echo bundler-failed\nexit 1")
	err = build(ctx, p)
	assert.ErrorContains(t, err, "building the frontend")
	assert.ErrorContains(t, err, "bundler-failed")

	p.binary = filepath.Join(log, "app")
	assert.ErrorContains(t, build(ctx, p), "create the binary directory")
}

func TestVerifierDispatchesCommands(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	v := newVerifier()
	installErr := errors.New("installation failed")
	v.install = func(options ...*playwright.RunOptions) error {
		require.Len(t, options, 1)
		assert.Equal(t, []string{"webkit"}, options[0].Browsers)
		return nil
	}
	require.NoError(t, v.run(ctx, nil))
	require.NoError(t, v.run(ctx, []string{"install"}))
	v.install = func(...*playwright.RunOptions) error { return installErr }
	assert.ErrorIs(t, v.run(ctx, []string{"install"}), installErr)

	fakeBuildTools(t)
	require.NoError(t, v.run(ctx, []string{"build"}))
	require.NoError(t, v.run(ctx, []string{"info"}))
	require.NoError(t, v.run(ctx, []string{"doctor"}))
	require.NoError(t, v.run(ctx, []string{"dialog", "last"}))
	require.NoError(t, v.run(ctx, []string{"stop"}))
	assert.ErrorIs(t, v.run(ctx, []string{"sql", "select 1"}), errNotRunning)
	assert.ErrorIs(t, v.run(ctx, []string{"logs"}), errNotRunning)
	assert.ErrorContains(t, v.run(ctx, []string{"start", "--wrong"}), "unknown flag")
	assert.ErrorContains(t, v.run(ctx, []string{"wrong"}), "unknown command")
	assert.ErrorIs(t, v.run(ctx, []string{"console"}), errNotRunning)

	require.NoError(t, os.Mkdir(p.hostLog, 0o700))
	assert.ErrorContains(t, v.run(ctx, []string{hostCommand}), "open the host log")

	t.Chdir(t.TempDir())
	assert.ErrorContains(t, v.run(ctx, []string{"info"}), "inside the Glint repository")
}

func TestVerifyMainHelpAndErrorExit(t *testing.T) {
	args := os.Args
	t.Cleanup(func() { os.Args = args })
	os.Args = []string{"verify", "--help"}
	main()

	code := 0
	runCLI([]string{"unknown"}, func(status int) { code = status })
	assert.Equal(t, 1, code)
}

func TestStartChecksStateAndBuild(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	v := newVerifier()
	assert.ErrorContains(t, v.start(ctx, p, []string{"--skip-build"}), "the binary is not built")

	require.NoError(t, writeInstance(p, instance{HostPID: os.Getpid()}))
	assert.ErrorContains(t, v.start(ctx, p, nil), "already running")
	require.NoError(t, os.Remove(p.file))
	require.NoError(t, os.MkdirAll(filepath.Dir(p.binary), 0o700))
	require.NoError(t, os.Symlink(p.binary, p.binary))
	_, err := staleReason(p)
	assert.ErrorContains(t, err, "stat the binary")
	assert.ErrorContains(t, v.start(ctx, p, nil), "stat the binary")
	assert.ErrorContains(t, doctor(ctx, p), "stat the binary")
	require.NoError(t, os.Remove(p.binary))

	tools := filepath.Dir(fakeBuildTools(t))
	writeScript(t, filepath.Join(tools, "go"), "exit 1")
	assert.ErrorContains(t, v.start(ctx, p, nil), "generating bindings")
	require.NoError(t, os.WriteFile(p.binary, nil, 0o600))

	noExec := errors.New("no executable")
	v.executable = func() (string, error) { return "", noExec }
	assert.ErrorIs(t, v.start(ctx, p, []string{"--skip-build"}), noExec)
	v.executable = func() (string, error) { return filepath.Join(p.state, "missing"), nil }
	assert.ErrorContains(t, v.start(ctx, p, []string{"--skip-build"}), "start the host")
}

func TestStartWaitsForDetachedHost(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	v := newVerifier()
	fakeBuildTools(t)
	path := filepath.Join(p.state, "host")
	writeScript(t, path, `printf '{"hostPid":%s,"hostPort":12345,"appPort":23456}\n' "$$" > "$GLINT_VERIFY_TEST_STATE_FILE.tmp"
mv "$GLINT_VERIFY_TEST_STATE_FILE.tmp" "$GLINT_VERIFY_TEST_STATE_FILE"
exec sleep 1`)
	t.Setenv("GLINT_VERIFY_TEST_STATE_FILE", p.file)
	v.executable = func() (string, error) { return path, nil }
	require.NoError(t, v.start(ctx, p, nil))
	state, err := readInstance(p)
	require.NoError(t, err)
	require.NotNil(t, state)
	assert.Equal(t, 12345, state.HostPort)
	require.NoError(t, printInfo(p))
	assert.FileExists(t, p.binary)
}

func TestWaitForHostReportsFailureAndCancellation(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	exited := make(chan struct{})
	close(exited)
	assert.ErrorContains(t, waitForHost(ctx, p, exited, time.Hour), "exited before it was ready")

	require.NoError(t, os.WriteFile(p.hostLog, []byte("Executable doesn't exist"), 0o600))
	err := waitForHost(ctx, p, exited, time.Hour)
	assert.ErrorContains(t, err, "Executable doesn't exist")
	assert.ErrorContains(t, err, "go tool verify install")
	assert.ErrorContains(t, waitForHost(ctx, p, nil, time.Millisecond), "not ready within 1ms")

	cancelled, cancel := context.WithCancel(ctx)
	cancel()
	assert.ErrorIs(t, waitForHost(cancelled, p, nil, time.Hour), context.Canceled)

	require.NoError(t, os.WriteFile(p.file, []byte("bad state"), 0o600))
	assert.ErrorContains(t, waitForHost(ctx, p, nil, time.Hour), "is not a go tool verify state")
}

func TestScanSourcesReportsInaccessibleRoot(t *testing.T) {
	p := testPaths(t)
	p.repo = filepath.Join(t.TempDir(), strings.Repeat("x", 256))
	require.NoError(t, os.MkdirAll(filepath.Dir(p.binary), 0o700))
	require.NoError(t, os.WriteFile(p.binary, nil, 0o600))
	_, err := staleReason(p)
	assert.ErrorContains(t, err, "scan")
	assert.ErrorContains(t, newVerifier().start(t.Context(), p, nil), "scan")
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
	require.NoError(t, os.MkdirAll(filepath.Dir(p.binary), 0o700))
	require.NoError(t, os.WriteFile(p.binary, nil, 0o600))
	future := time.Now().Add(time.Hour)
	require.NoError(t, os.Chtimes(p.binary, future, future))
	require.NoError(t, doctor(ctx, p))

	require.NoError(t, writeInstance(p, instance{HostPID: 0}))
	require.NoError(t, doctor(ctx, p))

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(server.Close)
	state := instance{HostPID: os.Getpid(), AppPort: serverPort(t, server), Executable: "old-executable"}
	require.NoError(t, writeInstance(p, state))
	require.NoError(t, os.MkdirAll(p.dialogs, 0o700))
	require.NoError(t, os.WriteFile(filepath.Join(p.dialogs, "confirm"), []byte("cancel"), 0o600))
	require.NoError(t, doctor(ctx, p))
	assert.True(t, appAnswers(ctx, state.AppPort))

	state.AppPort = -1
	require.NoError(t, writeInstance(p, state))
	require.NoError(t, doctor(ctx, p))
	assert.False(t, appAnswers(ctx, -1))
	assert.False(t, appAnswers(ctx, 0))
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
	require.NoError(t, writeInstance(p, instance{HostPID: cmd.Process.Pid}))
	require.NoError(t, os.MkdirAll(p.home, 0o700))
	require.NoError(t, stopInstance(t.Context(), p))
	<-exited
	assert.NoFileExists(t, p.file)
	assert.NoDirExists(t, p.home)
}

func TestStopForcesExitAfterTimeout(t *testing.T) {
	p := testPaths(t)
	ready := filepath.Join(p.state, "ready")
	cmd, exited := runningProcess(t, "/bin/sh", "-c", `trap '' TERM; : > "$1"; exec sleep 60`, "sh", ready)
	require.Eventually(t, func() bool {
		_, err := os.Stat(ready)
		return err == nil
	}, time.Second, time.Millisecond)

	require.NoError(t, writeInstance(p, instance{HostPID: cmd.Process.Pid}))
	require.NoError(t, stopInstanceWithin(t.Context(), p, time.Millisecond))
	<-exited
	status, ok := cmd.ProcessState.Sys().(syscall.WaitStatus)
	require.True(t, ok)
	assert.Equal(t, syscall.SIGKILL, status.Signal())
}

func TestCleanupAndRunDirectoryFailures(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	require.NoError(t, os.MkdirAll(filepath.Dir(p.binary), 0o700))
	require.NoError(t, os.WriteFile(p.binary, nil, 0o600))

	p.home = filepath.Join(p.state, strings.Repeat("x", 256))
	err := removeRunData(p)
	assert.ErrorContains(t, err, "remove")
	assert.ErrorContains(t, newVerifier().start(ctx, p, []string{"--skip-build"}), "remove")
	assert.ErrorContains(t, stopInstance(ctx, p), "remove")

	p.home = filepath.Join("/dev/fd", fmt.Sprintf("glint-test-%d", os.Getpid()))
	assert.ErrorContains(t, newVerifier().start(ctx, p, []string{"--skip-build"}), "create")
}

func TestStaleReasonSkipsMissingSources(t *testing.T) {
	p := testPaths(t)
	p.repo = t.TempDir()
	require.NoError(t, os.MkdirAll(filepath.Dir(p.binary), 0o700))
	require.NoError(t, os.WriteFile(p.binary, nil, 0o600))
	reason, err := staleReason(p)
	require.NoError(t, err)
	assert.Empty(t, reason)
}
