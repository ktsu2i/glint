package settings

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	shortcutsSettingKey = "shortcuts"

	// MaxShortcutActions bounds how many actions can have their own key.
	MaxShortcutActions   = 64
	maxShortcutKeyLength = 24
)

var ErrInvalidShortcuts = errors.New("shortcuts must name actions and give each a key such as Mod+Shift+F, or none")

// shortcutActionPattern matches action names such as reader.nextPage.
var shortcutActionPattern = regexp.MustCompile(`^[a-z][A-Za-z0-9]{0,31}(\.[a-z][A-Za-z0-9]{0,31}){0,3}$`)

// shortcutModifiers are the modifier prefixes a key may carry, in the order they must appear.
var shortcutModifiers = []string{"Mod+", "Alt+", "Shift+"}

// ShortcutSettings holds the key the user chose for each action. Actions it leaves out keep
// their default key; an empty key turns the action off. The frontend names the actions and
// their defaults, so here they are only checked for form.
type ShortcutSettings struct {
	Bindings map[string]string
}

func (manager *Manager) GetShortcuts(ctx context.Context) (ShortcutSettings, error) {
	value, err := manager.store.Setting(ctx, shortcutsSettingKey)
	if err != nil {
		return ShortcutSettings{}, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return ShortcutSettings{Bindings: map[string]string{}}, nil
	}
	var bindings map[string]string
	if err := json.Unmarshal([]byte(value), &bindings); err != nil || validateShortcuts(bindings) != nil {
		return ShortcutSettings{}, fmt.Errorf("invalid saved shortcuts %q", value)
	}
	return ShortcutSettings{Bindings: bindings}, nil
}

func (manager *Manager) SaveShortcuts(ctx context.Context, request ShortcutSettings) (ShortcutSettings, error) {
	if err := validateShortcuts(request.Bindings); err != nil {
		return ShortcutSettings{}, err
	}
	bindings := maps.Clone(request.Bindings)
	if bindings == nil {
		bindings = map[string]string{}
	}
	// A map of strings to strings always encodes.
	value, _ := json.Marshal(bindings)
	if err := manager.store.SaveSetting(ctx, shortcutsSettingKey, string(value)); err != nil {
		return ShortcutSettings{}, err
	}
	return ShortcutSettings{Bindings: bindings}, nil
}

func validateShortcuts(bindings map[string]string) error {
	if len(bindings) > MaxShortcutActions {
		return ErrInvalidShortcuts
	}
	for action, key := range bindings {
		if !shortcutActionPattern.MatchString(action) || (key != "" && !validShortcut(key)) {
			return ErrInvalidShortcuts
		}
	}
	return nil
}

// validShortcut reports whether a key is written as the frontend records it: optional Mod+,
// Alt+, and Shift+ prefixes in that order, then the key itself.
func validShortcut(shortcut string) bool {
	key := shortcut
	for _, modifier := range shortcutModifiers {
		key = strings.TrimPrefix(key, modifier)
	}
	if key == "" || len(key) > maxShortcutKeyLength || !utf8.ValidString(key) {
		return false
	}
	// A plus sign is a key of its own (Mod++), never part of a longer one.
	if key != "+" && strings.Contains(key, "+") {
		return false
	}
	for _, r := range key {
		if unicode.IsSpace(r) || unicode.IsControl(r) {
			return false
		}
	}
	return true
}
