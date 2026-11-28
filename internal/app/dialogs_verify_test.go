//go:build verify

package app

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestScriptedDialogsAnswerOnce(t *testing.T) {
	dir := t.TempDir()
	dialog := scriptedDialogs{dir: dir}
	require.NoError(t, os.WriteFile(filepath.Join(dir, "open-file"), []byte("/books/a.pdf\n"), 0o600))

	path, err := dialog.chooseBookFile(t.Context(), "Add a book")
	require.NoError(t, err)
	assert.Equal(t, "/books/a.pdf", path)
	last, err := os.ReadFile(filepath.Join(dir, "last-dialog"))
	require.NoError(t, err)
	assert.Equal(t, "open-file\nAdd a book\n", string(last))

	path, err = dialog.chooseBookFile(t.Context(), "Add a book")
	require.NoError(t, err)
	assert.Empty(t, path, "a consumed answer cancels the next dialog")
}

func TestScriptedDialogsConfirm(t *testing.T) {
	dir := t.TempDir()
	dialog := scriptedDialogs{dir: dir}
	require.NoError(t, os.WriteFile(filepath.Join(dir, "confirm"), []byte("accept"), 0o600))

	accepted, err := dialog.confirm(t.Context(), confirmation{title: "Remove"})
	require.NoError(t, err)
	assert.True(t, accepted)

	accepted, err = dialog.confirm(t.Context(), confirmation{title: "Remove"})
	require.NoError(t, err)
	assert.False(t, accepted)
}

func TestScriptedDialogsRequireDirectory(t *testing.T) {
	_, err := scriptedDialogs{}.chooseBookFile(t.Context(), "Add a book")
	assert.ErrorContains(t, err, verifyDialogsEnv)
}

func TestScriptedDialogsRejectCancelledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := scriptedDialogs{dir: t.TempDir()}.chooseBookFile(ctx, "Add a book")
	assert.ErrorIs(t, err, context.Canceled)
}

func TestScriptedDialogReportsFilesystemFailures(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := (scriptedDialogs{}).confirm(ctx, confirmation{})
	assert.ErrorIs(t, err, context.Canceled)

	dir := t.TempDir()
	dialog := scriptedDialogs{dir: dir}
	require.NoError(t, os.Mkdir(filepath.Join(dir, "last-dialog"), 0o700))
	_, err = dialog.confirm(t.Context(), confirmation{})
	assert.ErrorContains(t, err, "record dialog:")
	require.NoError(t, os.Remove(filepath.Join(dir, "last-dialog")))
	require.NoError(t, os.Mkdir(filepath.Join(dir, "confirm"), 0o700))
	_, err = dialog.confirm(t.Context(), confirmation{})
	assert.ErrorContains(t, err, "read dialog answer:")
}

func TestScriptedDialogReportsUnremovableAnswer(t *testing.T) {
	path := filepath.Join(t.TempDir(), "answer")
	require.NoError(t, os.WriteFile(path, []byte("accept"), 0o600))
	file, err := os.Open(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = file.Close() })

	_, err = (scriptedDialogs{dir: "/dev/fd"}).take(strconv.FormatUint(uint64(file.Fd()), 10))
	assert.ErrorContains(t, err, "consume dialog answer:")
}
