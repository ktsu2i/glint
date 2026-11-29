//go:build server

package main_test

import (
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	glint "github.com/ktsu2i/glint"
)

func TestMainRunsWailsServer(t *testing.T) {
	const childEnv = "GLINT_TEST_WAILS_SERVER"
	if os.Getenv(childEnv) == "" {
		executable, err := os.Executable()
		require.NoError(t, err)
		args := []string{"-test.run=^TestMainRunsWailsServer$"}
		if coverDir := os.Getenv("GOCOVERDIR"); testing.CoverMode() != "" && coverDir != "" {
			args = append(args, "-test.gocoverdir="+coverDir)
		}
		cmd := exec.CommandContext(t.Context(), executable, args...)
		cmd.Env = append(cmd.Environ(), childEnv+"=1")
		output, err := cmd.CombinedOutput()
		require.NoError(t, err, "%s", output)
		return
	}

	base := testConfigDirectory(t)
	listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	require.NoError(t, err)
	port := listener.Addr().(*net.TCPAddr).Port
	require.NoError(t, listener.Close())
	t.Setenv("WAILS_SERVER_HOST", "127.0.0.1")
	t.Setenv("WAILS_SERVER_PORT", strconv.Itoa(port))

	url := fmt.Sprintf("http://127.0.0.1:%d/wails/runtime.js", port)
	client := &http.Client{Timeout: time.Second}
	done := make(chan struct{})
	go func() {
		defer close(done)
		glint.Main()
	}()
	require.Eventually(t, func() bool {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, url, nil)
		if err != nil {
			return false
		}
		response, err := client.Do(req)
		if err != nil {
			return false
		}
		_, err = io.Copy(io.Discard, response.Body)
		_ = response.Body.Close()
		return err == nil && response.StatusCode == http.StatusOK
	}, 5*time.Second, 10*time.Millisecond)
	assert.FileExists(t, filepath.Join(base, glint.DataDirectoryName, "library.sqlite3"))

	require.NoError(t, syscall.Kill(os.Getpid(), syscall.SIGTERM))
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		require.Fail(t, "Wails server did not stop")
	}
}
