package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"runtime"
	"syscall"
	"time"
)

const modulePath = "github.com/ktsu2i/glint"

// paths are the files of one verification instance, one per checkout.
type paths struct {
	repo     string
	state    string
	binary   string
	file     string
	home     string
	config   string
	dialogs  string
	appLog   string
	hostLog  string
	database string
}

// runData lists what start creates and stop deletes. The binary is kept so the
// next start can skip the build.
func (p paths) runData() []string {
	return []string{p.home, p.dialogs, p.file, p.appLog, p.hostLog}
}

func resolvePaths() (paths, error) {
	repo, err := findRepository()
	if err != nil {
		return paths{}, err
	}
	state := os.Getenv("GLINT_VERIFY_STATE")
	if state == "" {
		sum := sha256.Sum256([]byte(repo))
		state = filepath.Join(os.TempDir(), "glint-verify-"+hex.EncodeToString(sum[:4]))
	}
	home := filepath.Join(state, "home")
	config := userConfigDir(runtime.GOOS, home)
	return paths{
		repo:     repo,
		state:    state,
		binary:   filepath.Join(state, "bin", "glint-verify"),
		file:     filepath.Join(state, "state.json"),
		home:     home,
		config:   config,
		dialogs:  filepath.Join(state, "dialogs"),
		appLog:   filepath.Join(state, "app.log"),
		hostLog:  filepath.Join(state, "host.log"),
		database: filepath.Join(config, "Glint", "library.sqlite3"),
	}, nil
}

// userConfigDir is what os.UserConfigDir returns to the app under home on goos.
// The host also sets XDG_CONFIG_HOME to it, so a value inherited from the caller
// cannot point the app at the real config directory on Linux.
func userConfigDir(goos, home string) string {
	if goos == "darwin" {
		return filepath.Join(home, "Library", "Application Support")
	}
	return filepath.Join(home, ".config")
}

// findRepository walks up to the Glint module root, so the tool works anywhere in the checkout.
func findRepository() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", fmt.Errorf("resolve working directory: %w", err)
	}
	for {
		data, err := os.ReadFile(filepath.Join(dir, "go.mod"))
		if err == nil && bytes.HasPrefix(data, []byte("module "+modulePath+"\n")) {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", errors.New("run go tool verify inside the Glint repository")
		}
		dir = parent
	}
}

// instance is what the host writes once the app and the page are ready.
type instance struct {
	HostPID    int       `json:"hostPid"`
	HostPort   int       `json:"hostPort"`
	AppPort    int       `json:"appPort"`
	Executable string    `json:"executable"`
	StartedAt  time.Time `json:"startedAt"`
}

func readInstance(p paths) (*instance, error) {
	data, err := os.ReadFile(p.file)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, nil //nolint:nilnil // no instance is a normal state, not an error
	}
	if err != nil {
		return nil, fmt.Errorf("read state: %w", err)
	}
	var state instance
	if err := json.Unmarshal(data, &state); err != nil {
		return nil, fmt.Errorf("%s is not a go tool verify state. Run `stop`: %w", p.file, err)
	}
	return &state, nil
}

func writeInstance(p paths, state instance) error {
	data, err := json.Marshal(state)
	if err != nil {
		return fmt.Errorf("encode state: %w", err)
	}
	if err := os.WriteFile(p.file, data, 0o600); err != nil {
		return fmt.Errorf("write state: %w", err)
	}
	return nil
}

func isAlive(pid int) bool {
	return pid > 0 && syscall.Kill(pid, 0) == nil
}
