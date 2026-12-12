package main_test

import (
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
