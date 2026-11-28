package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestLocalCommandsReportErrors(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	require.NoError(t, dialog(p, []string{"last"}))
	assert.ErrorContains(t, dialog(p, nil), "usage: dialog")
	assert.ErrorContains(t, query(ctx, p, nil), "usage: sql")
	assert.ErrorIs(t, query(ctx, p, []string{"SELECT", "1"}), errNotRunning)
	assert.ErrorIs(t, printLogs(p), errNotRunning)
	require.NoError(t, os.WriteFile(p.appLog, []byte("server log\n"), 0o600))
	require.NoError(t, printLogs(p))

	require.NoError(t, os.MkdirAll(p.dialogs, 0o700))
	assert.ErrorContains(t, dialog(p, []string{"unknown", "value"}), "unknown dialog")
	last := filepath.Join(p.dialogs, "last-dialog")
	require.NoError(t, os.WriteFile(last, []byte("open-file\nChoose\n"), 0o600))
	require.NoError(t, dialog(p, []string{"last"}))
	require.NoError(t, os.Remove(last))
	require.NoError(t, os.Mkdir(last, 0o700))
	assert.ErrorContains(t, dialog(p, []string{"last"}), "read the last dialog")

	book := filepath.Join(t.TempDir(), "book.pdf")
	require.NoError(t, os.WriteFile(book, nil, 0o600))
	require.NoError(t, os.Mkdir(filepath.Join(p.dialogs, "open-file"), 0o700))
	assert.ErrorContains(t, dialog(p, []string{"open-file", book}), "write the dialog answer")
	require.NoError(t, os.Mkdir(filepath.Join(p.dialogs, "confirm"), 0o700))
	assert.ErrorContains(t, dialog(p, []string{"confirm", "accept"}), "write the dialog answer")

	require.NoError(t, os.MkdirAll(filepath.Dir(p.database), 0o700))
	require.NoError(t, os.WriteFile(p.database, nil, 0o600))
	require.NoError(t, query(ctx, p, []string{"SELECT", "x'41'"}))
	assert.ErrorContains(t, query(ctx, p, []string{"SELECT", "missing"}), "query:")

	_, err := runQuery(ctx, p.database, "SELECT 1 UNION ALL SELECT abs(-9223372036854775808)")
	assert.ErrorContains(t, err, "read rows:")
}

func TestLocalCommandsReportMissingWorkingDirectory(t *testing.T) {
	p := testPaths(t)
	require.NoError(t, os.MkdirAll(p.dialogs, 0o700))
	cwd := t.TempDir()
	t.Chdir(cwd)
	require.NoError(t, os.Remove(cwd))
	if _, err := os.Getwd(); err == nil {
		t.Skip("the OS still resolves a working directory after it has been removed")
	}

	_, err := findRepository()
	assert.ErrorContains(t, err, "resolve working directory")
	assert.ErrorContains(t, dialog(p, []string{"open-file", "book.pdf"}), "resolve book.pdf")
	h, _ := actionHost()
	_, err = h.run(t.Context(), "screenshot", []string{"relative.png"})
	assert.ErrorIs(t, err, os.ErrNotExist)
}

type failedQueryRows struct {
	columnsErr error
	scanErr    error
}

func (r failedQueryRows) Columns() ([]string, error) { return []string{"name"}, r.columnsErr }
func (r failedQueryRows) Next() bool                 { return r.scanErr != nil }
func (r failedQueryRows) Scan(...any) error          { return r.scanErr }

func TestFormatRowsReportsReadErrors(t *testing.T) {
	failure := errors.New("unavailable")
	for message, rows := range map[string]failedQueryRows{
		"read columns": {columnsErr: failure},
		"read a row":   {scanErr: failure},
	} {
		_, err := formatRows(rows)
		assert.ErrorIs(t, err, failure)
		assert.ErrorContains(t, err, message)
	}
}

func TestInvalidInstanceFiles(t *testing.T) {
	p := testPaths(t)
	t.Setenv("GLINT_VERIFY_STATE", "")
	defaultPaths, err := resolvePaths()
	require.NoError(t, err)
	assert.Contains(t, defaultPaths.state, "glint-verify-")
	assert.False(t, isAlive(0))

	require.NoError(t, os.WriteFile(p.file, []byte("corrupt"), 0o600))
	_, err = readInstance(p)
	assert.ErrorContains(t, err, "is not a go tool verify state")
	assert.ErrorContains(t, printInfo(p), "is not a go tool verify state")
	assert.ErrorContains(t, doctor(t.Context(), p), "is not a go tool verify state")
	assert.ErrorContains(t, newVerifier().start(t.Context(), p, nil), "is not a go tool verify state")
	assert.ErrorContains(t, stopInstance(t.Context(), p), "is not a go tool verify state")
	_, err = sendToHost(t.Context(), p, "console", nil)
	assert.ErrorContains(t, err, "is not a go tool verify state")

	require.NoError(t, os.Remove(p.file))
	require.NoError(t, os.Mkdir(p.file, 0o700))
	_, err = readInstance(p)
	assert.ErrorContains(t, err, "read state:")
	assert.ErrorContains(t, writeInstance(p, instance{}), "write state:")
	assert.ErrorContains(t, writeInstance(p, instance{StartedAt: time.Date(10000, 1, 1, 0, 0, 0, 0, time.UTC)}), "encode state:")
}
