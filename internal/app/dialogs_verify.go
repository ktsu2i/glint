//go:build verify

package app

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// verifyDialogsEnv names the directory a verification driver uses to answer
// native dialogs, which a browser driving server mode cannot reach.
const verifyDialogsEnv = "GLINT_VERIFY_DIALOGS"

func newDialogs(*application.App) dialogs {
	return scriptedDialogs{dir: os.Getenv(verifyDialogsEnv)}
}

// newBrowser records links instead of opening them, so a verification driver
// can check which link the app tried to open.
func newBrowser(*application.App) browser {
	return scriptedDialogs{dir: os.Getenv(verifyDialogsEnv)}
}

// scriptedDialogs answers each dialog from a file the driver writes, then removes it.
// A missing answer cancels. The last dialog shown is written to last-dialog.
type scriptedDialogs struct{ dir string }

func (d scriptedDialogs) chooseBookFile(ctx context.Context, title string) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	return d.answer("open-file", title)
}

// chooseBookFiles reads one path per line of the answer.
func (d scriptedDialogs) chooseBookFiles(ctx context.Context, title string) ([]string, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	answer, err := d.answer("open-file", title)
	if err != nil {
		return nil, err
	}
	var paths []string
	for line := range strings.Lines(answer) {
		if path := strings.TrimSpace(line); path != "" {
			paths = append(paths, path)
		}
	}
	return paths, nil
}

func (d scriptedDialogs) confirm(ctx context.Context, request confirmation) (bool, error) {
	if err := ctx.Err(); err != nil {
		return false, err
	}
	answer, err := d.answer("confirm", request.title)
	if err != nil {
		return false, err
	}
	return answer == "accept", nil
}

// answer consumes the answer before recording the dialog, so once a driver
// sees the dialog in last-dialog, it can write the answer for the next one
// without the current dialog reading it.
func (d scriptedDialogs) answer(kind, title string) (string, error) {
	if d.dir == "" {
		return "", fmt.Errorf("%s is not set", verifyDialogsEnv)
	}
	answer, err := d.take(kind)
	if err != nil {
		return "", err
	}
	if err := d.record(kind, title); err != nil {
		return "", err
	}
	return answer, nil
}

// openURL writes the link to opened-url instead of opening it.
func (d scriptedDialogs) openURL(ctx context.Context, url string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if d.dir == "" {
		return fmt.Errorf("%s is not set", verifyDialogsEnv)
	}
	if err := os.WriteFile(filepath.Join(d.dir, "opened-url"), []byte(url+"\n"), 0o600); err != nil {
		return fmt.Errorf("record opened link: %w", err)
	}
	return nil
}

func (d scriptedDialogs) record(kind, title string) error {
	if d.dir == "" {
		return fmt.Errorf("%s is not set", verifyDialogsEnv)
	}
	if err := os.WriteFile(filepath.Join(d.dir, "last-dialog"), []byte(kind+"\n"+title+"\n"), 0o600); err != nil {
		return fmt.Errorf("record dialog: %w", err)
	}
	return nil
}

func (d scriptedDialogs) take(name string) (string, error) {
	path := filepath.Join(d.dir, name)
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read dialog answer: %w", err)
	}
	if err := os.Remove(path); err != nil {
		return "", fmt.Errorf("consume dialog answer: %w", err)
	}
	return strings.TrimSpace(string(data)), nil
}
