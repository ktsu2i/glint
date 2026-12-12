package main_test

import (
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	verify "github.com/ktsu2i/glint/cmd/verify"
)

func TestLocalCommandsReportErrors(t *testing.T) {
	p := testPaths(t)
	ctx := t.Context()
	require.NoError(t, verify.Dialog(p, []string{"last"}))
	assert.ErrorContains(t, verify.Dialog(p, nil), "usage: dialog")
	assert.ErrorContains(t, verify.Query(ctx, p, nil), "usage: sql")
	assert.ErrorIs(t, verify.Query(ctx, p, []string{"SELECT", "1"}), verify.ErrNotRunning)
	assert.ErrorIs(t, verify.PrintLogs(p), verify.ErrNotRunning)
	require.NoError(t, os.WriteFile(p.AppLog(), []byte("server log\n"), 0o600))
	require.NoError(t, verify.PrintLogs(p))

	require.NoError(t, os.MkdirAll(p.Dialogs(), 0o700))
	assert.ErrorContains(t, verify.Dialog(p, []string{"unknown", "value"}), "unknown dialog")
	last := filepath.Join(p.Dialogs(), "last-dialog")
	require.NoError(t, os.WriteFile(last, []byte("open-file\nChoose\n"), 0o600))
	require.NoError(t, verify.Dialog(p, []string{"last"}))
	require.NoError(t, os.Remove(last))
	require.NoError(t, os.Mkdir(last, 0o700))
	assert.ErrorContains(t, verify.Dialog(p, []string{"last"}), "read the last dialog")

	book := filepath.Join(t.TempDir(), "book.pdf")
	require.NoError(t, os.WriteFile(book, nil, 0o600))
	require.NoError(t, os.Mkdir(filepath.Join(p.Dialogs(), "open-file"), 0o700))
	assert.ErrorContains(t, verify.Dialog(p, []string{"open-file", book}), "write the dialog answer")
	require.NoError(t, os.Mkdir(filepath.Join(p.Dialogs(), "confirm"), 0o700))
	assert.ErrorContains(t, verify.Dialog(p, []string{"confirm", "accept"}), "write the dialog answer")

	require.NoError(t, os.MkdirAll(filepath.Dir(p.Database()), 0o700))
	require.NoError(t, os.WriteFile(p.Database(), nil, 0o600))
	require.NoError(t, verify.Query(ctx, p, []string{"SELECT", "x'41'"}))
	assert.ErrorContains(t, verify.Query(ctx, p, []string{"SELECT", "missing"}), "query:")

	_, err := verify.RunQuery(ctx, p.Database(), "SELECT 1 UNION ALL SELECT abs(-9223372036854775808)")
	assert.ErrorContains(t, err, "read rows:")
}

func TestLocalCommandsReportUnresolvableWorkingDirectory(t *testing.T) {
	p := testPaths(t)
	require.NoError(t, os.MkdirAll(p.Dialogs(), 0o700))
	cwd := t.TempDir()
	t.Chdir(cwd)
	// Without search permission, "." cannot be resolved. Removing the directory
	// instead is not enough on macOS, which still resolves it.
	require.NoError(t, os.Chmod(cwd, 0))
	t.Cleanup(func() { _ = os.Chmod(cwd, 0o700) })
	if _, err := os.Getwd(); err == nil {
		t.Skip("the working directory still resolves without permission (running as root)")
	}

	_, err := verify.FindRepository()
	assert.ErrorContains(t, err, "resolve working directory")
	assert.ErrorContains(t, verify.Dialog(p, []string{"open-file", "book.pdf"}), "resolve book.pdf")
	h, _ := actionHost()
	_, err = h.Run(t.Context(), "screenshot", []string{"relative.png"})
	assert.ErrorIs(t, err, os.ErrPermission)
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
		_, err := verify.FormatRows(rows)
		assert.ErrorIs(t, err, failure)
		assert.ErrorContains(t, err, message)
	}
}

func TestInvalidInstanceFiles(t *testing.T) {
	p := testPaths(t)
	t.Setenv("GLINT_VERIFY_STATE", "")
	defaultPaths, err := verify.ResolvePaths()
	require.NoError(t, err)
	assert.Contains(t, defaultPaths.State(), "glint-verify-")
	assert.False(t, verify.IsAlive(0))

	require.NoError(t, os.WriteFile(p.File(), []byte("corrupt"), 0o600))
	_, err = verify.ReadInstance(p)
	assert.ErrorContains(t, err, "is not a go tool verify state")
	assert.ErrorContains(t, verify.PrintInfo(p), "is not a go tool verify state")
	assert.ErrorContains(t, verify.Doctor(t.Context(), p), "is not a go tool verify state")
	assert.ErrorContains(t, verify.NewVerifier().Start(t.Context(), p, nil), "is not a go tool verify state")
	assert.ErrorContains(t, verify.StopInstance(t.Context(), p), "is not a go tool verify state")
	_, err = verify.SendToHost(t.Context(), p, "console", nil)
	assert.ErrorContains(t, err, "is not a go tool verify state")

	require.NoError(t, os.Remove(p.File()))
	require.NoError(t, os.Mkdir(p.File(), 0o700))
	_, err = verify.ReadInstance(p)
	assert.ErrorContains(t, err, "read state:")
	assert.ErrorContains(t, verify.WriteInstance(p, verify.Instance{}), "write state:")
	assert.ErrorContains(t, verify.WriteInstance(p, verify.Instance{StartedAt: time.Date(10000, 1, 1, 0, 0, 0, 0, time.UTC)}), "encode state:")
}

func TestDialogAnswers(t *testing.T) {
	p := testPaths(t)
	assert.ErrorIs(t, verify.Dialog(p, []string{"confirm", "accept"}), verify.ErrNotRunning)

	require.NoError(t, os.MkdirAll(p.Dialogs(), 0o700))
	book := filepath.Join(t.TempDir(), "book.pdf")
	require.NoError(t, os.WriteFile(book, nil, 0o600))
	require.NoError(t, verify.Dialog(p, []string{"open-file", book}))
	require.NoError(t, verify.Dialog(p, []string{"confirm", "cancel"}))

	answer, err := os.ReadFile(filepath.Join(p.Dialogs(), "open-file"))
	require.NoError(t, err)
	assert.Equal(t, book, string(answer))
	answer, err = os.ReadFile(filepath.Join(p.Dialogs(), "confirm"))
	require.NoError(t, err)
	assert.Equal(t, "cancel", string(answer))

	assert.Error(t, verify.Dialog(p, []string{"confirm", "maybe"}))
	assert.Error(t, verify.Dialog(p, []string{"open-file", filepath.Join(t.TempDir(), "missing.pdf")}))
	assert.Error(t, verify.Dialog(p, []string{"confirm", "accept", "cancel"}))

	other := filepath.Join(t.TempDir(), "other.epub")
	require.NoError(t, os.WriteFile(other, nil, 0o600))
	require.NoError(t, verify.Dialog(p, []string{"open-file", book, other}))
	answer, err = os.ReadFile(filepath.Join(p.Dialogs(), "open-file"))
	require.NoError(t, err)
	assert.Equal(t, book+"\n"+other, string(answer))
}

func TestRunQueryFormatsRows(t *testing.T) {
	database := filepath.Join(t.TempDir(), "library.sqlite3")
	db, err := sql.Open("sqlite", database)
	require.NoError(t, err)
	_, err = db.ExecContext(t.Context(), `
		CREATE TABLE bookmarks (page INTEGER, cfi TEXT, progress REAL, note TEXT);
		INSERT INTO bookmarks VALUES (2, '', 0, NULL), (3, 'epubcfi(/6/4)', 0.5, 'x');`)
	require.NoError(t, err)
	require.NoError(t, db.Close())

	output, err := verify.RunQuery(t.Context(), database, "select * from bookmarks order by page")
	require.NoError(t, err)
	assert.Equal(t, "page|cfi|progress|note\n2||0|\n3|epubcfi(/6/4)|0.5|x\n", output)

	_, err = verify.RunQuery(t.Context(), database, "delete from bookmarks")
	assert.Error(t, err, "the database is opened read-only")
}
