//go:build verify

package app_test

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/app"
)

func TestScriptedDialogsAnswerOnce(t *testing.T) {
	dir := t.TempDir()
	dialog := app.NewScriptedDialogs(dir)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "open-file"), []byte("/books/a.pdf\n"), 0o600))

	path, err := dialog.ChooseBookFile(t.Context(), "Add a book")
	require.NoError(t, err)
	assert.Equal(t, "/books/a.pdf", path)
	last, err := os.ReadFile(filepath.Join(dir, "last-dialog"))
	require.NoError(t, err)
	assert.Equal(t, "open-file\nAdd a book\n", string(last))

	path, err = dialog.ChooseBookFile(t.Context(), "Add a book")
	require.NoError(t, err)
	assert.Empty(t, path, "a consumed answer cancels the next dialog")
}

func TestScriptedDialogsAnswerSeveralFilesOnePerLine(t *testing.T) {
	dir := t.TempDir()
	dialog := app.NewScriptedDialogs(dir)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "open-file"), []byte("/books/a.pdf\n\n/books/b.epub\n"), 0o600))

	paths, err := dialog.ChooseBookFiles(t.Context(), "Add books")
	require.NoError(t, err)
	assert.Equal(t, []string{"/books/a.pdf", "/books/b.epub"}, paths)
	last, err := os.ReadFile(filepath.Join(dir, "last-dialog"))
	require.NoError(t, err)
	assert.Equal(t, "open-file\nAdd books\n", string(last))

	paths, err = dialog.ChooseBookFiles(t.Context(), "Add books")
	require.NoError(t, err)
	assert.Empty(t, paths, "a consumed answer cancels the next dialog")

	_, err = app.NewScriptedDialogs("").ChooseBookFiles(t.Context(), "Add books")
	assert.ErrorContains(t, err, app.VerifyDialogsEnv)
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err = dialog.ChooseBookFiles(ctx, "Add books")
	assert.ErrorIs(t, err, context.Canceled)
}

func TestScriptedDialogsConfirm(t *testing.T) {
	dir := t.TempDir()
	dialog := app.NewScriptedDialogs(dir)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "confirm"), []byte("accept"), 0o600))

	accepted, err := dialog.Confirm(t.Context(), app.Confirmation{Title: "Remove"})
	require.NoError(t, err)
	assert.True(t, accepted)

	accepted, err = dialog.Confirm(t.Context(), app.Confirmation{Title: "Remove"})
	require.NoError(t, err)
	assert.False(t, accepted)
}

func TestScriptedDialogsConsumeTheAnswerBeforeRecordingTheDialog(t *testing.T) {
	dir := t.TempDir()
	dialog := app.NewScriptedDialogs(dir)
	require.NoError(t, os.WriteFile(filepath.Join(dir, "confirm"), []byte("accept"), 0o600))
	require.NoError(t, os.Mkdir(filepath.Join(dir, "last-dialog"), 0o700))

	_, err := dialog.Confirm(t.Context(), app.Confirmation{Title: "Remove"})
	require.ErrorContains(t, err, "record dialog:")
	assert.NoFileExists(t, filepath.Join(dir, "confirm"), "the answer is taken before last-dialog is written")
}

func TestScriptedDialogsRequireDirectory(t *testing.T) {
	_, err := app.NewScriptedDialogs("").ChooseBookFile(t.Context(), "Add a book")
	assert.ErrorContains(t, err, app.VerifyDialogsEnv)
}

func TestScriptedDialogsRejectCancelledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := app.NewScriptedDialogs(t.TempDir()).ChooseBookFile(ctx, "Add a book")
	assert.ErrorIs(t, err, context.Canceled)
}

func TestScriptedDialogReportsFilesystemFailures(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	_, err := app.NewScriptedDialogs("").Confirm(ctx, app.Confirmation{})
	assert.ErrorIs(t, err, context.Canceled)

	dir := t.TempDir()
	dialog := app.NewScriptedDialogs(dir)
	require.NoError(t, os.Mkdir(filepath.Join(dir, "last-dialog"), 0o700))
	_, err = dialog.Confirm(t.Context(), app.Confirmation{})
	assert.ErrorContains(t, err, "record dialog:")
	require.NoError(t, os.Remove(filepath.Join(dir, "last-dialog")))
	require.NoError(t, os.Mkdir(filepath.Join(dir, "confirm"), 0o700))
	_, err = dialog.Confirm(t.Context(), app.Confirmation{})
	assert.ErrorContains(t, err, "read dialog answer:")
}

func TestScriptedDialogReportsUnremovableAnswer(t *testing.T) {
	path := filepath.Join(t.TempDir(), "answer")
	require.NoError(t, os.WriteFile(path, []byte("accept"), 0o600))
	file, err := os.Open(path)
	require.NoError(t, err)
	t.Cleanup(func() { _ = file.Close() })

	_, err = app.TakeScriptedAnswer("/dev/fd", strconv.FormatUint(uint64(file.Fd()), 10))
	assert.ErrorContains(t, err, "consume dialog answer:")
}

func TestScriptedBrowserRecordsOpenedLink(t *testing.T) {
	dir := t.TempDir()
	require.NoError(t, app.NewScriptedBrowser(dir).OpenURL(t.Context(), "https://example.com"))
	opened, err := os.ReadFile(filepath.Join(dir, "opened-url"))
	require.NoError(t, err)
	assert.Equal(t, "https://example.com\n", string(opened))
}

func TestScriptedBrowserRequiresDirectory(t *testing.T) {
	err := app.NewScriptedBrowser("").OpenURL(t.Context(), "https://example.com")
	assert.ErrorContains(t, err, app.VerifyDialogsEnv)
}

func TestScriptedBrowserRejectsCancelledContext(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	err := app.NewScriptedBrowser(t.TempDir()).OpenURL(ctx, "https://example.com")
	assert.ErrorIs(t, err, context.Canceled)
}
