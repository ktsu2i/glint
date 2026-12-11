package main_test

import (
	"database/sql"
	"os"
	"path/filepath"
	"runtime"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	verify "github.com/ktsu2i/glint/cmd/verify"
)

func testPaths(t *testing.T) verify.Paths {
	t.Helper()
	t.Setenv("GLINT_VERIFY_STATE", t.TempDir())
	p, err := verify.ResolvePaths()
	require.NoError(t, err)
	return p
}

func TestRoleSelector(t *testing.T) {
	assert.Equal(t, `role=button[name="Add Book"s]`, verify.RoleSelector("button", "Add Book"))
	assert.Equal(t, `role=button[name="Say \"hi\""s]`, verify.RoleSelector("button", `Say "hi"`))
	assert.Equal(t, `role=button[name=/Continue .+/]`, verify.RoleSelector("button", "/Continue .+/"))
	assert.Equal(t, `role=button[name=/continue/i]`, verify.RoleSelector("button", "/continue/i"))
}

func TestResolvePathsFindsRepositoryFromSubdirectory(t *testing.T) {
	root := testPaths(t).Repo()
	t.Chdir(filepath.Join(root, "internal", "app"))
	p, err := verify.ResolvePaths()
	require.NoError(t, err)
	assert.Equal(t, root, p.Repo())
	assert.Equal(t, filepath.Join(verify.UserConfigDir(runtime.GOOS, filepath.Join(p.State(), "home")), "Glint", "library.sqlite3"), p.Database())
}

func TestUserConfigDirMatchesTheApp(t *testing.T) {
	home := t.TempDir()
	assert.Equal(t, filepath.Join(home, "Library", "Application Support"), verify.UserConfigDir("darwin", home))
	assert.Equal(t, filepath.Join(home, ".config"), verify.UserConfigDir("linux", home))
}

func TestResolvePathsOutsideRepository(t *testing.T) {
	t.Chdir(t.TempDir())
	_, err := verify.ResolvePaths()
	assert.ErrorContains(t, err, "inside the Glint repository")
}

func TestInstanceRoundTrip(t *testing.T) {
	p := testPaths(t)
	state, err := verify.ReadInstance(p)
	require.NoError(t, err)
	assert.Nil(t, state, "no state file means not running")

	want := verify.Instance{HostPID: 1, HostPort: 2, AppPort: 3, Executable: "/bin/x", StartedAt: time.Unix(10, 0).UTC()}
	require.NoError(t, verify.WriteInstance(p, want))
	got, err := verify.ReadInstance(p)
	require.NoError(t, err)
	require.NotNil(t, got)
	assert.Equal(t, want, *got)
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
