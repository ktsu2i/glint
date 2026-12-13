package settings

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

const (
	shortcutsSettingKey = "shortcuts"

	// MaxShortcutActions bounds how many actions can have their own keys.
	MaxShortcutActions = 64
	// MaxShortcutsPerAction bounds the keys one action can have.
	MaxShortcutsPerAction = 8
	maxShortcutKeyLength  = 24
)

var ErrInvalidShortcuts = errors.New("shortcuts must name actions and keys such as Mod+Shift+F, at most 8 keys per action")

// shortcutActionPattern matches action names such as reader.nextPage.
var shortcutActionPattern = regexp.MustCompile(`^[a-z][A-Za-z0-9]{0,31}(\.[a-z][A-Za-z0-9]{0,31}){0,3}$`)

// shortcutModifiers are the modifier prefixes a key may carry, in the order they must appear.
var shortcutModifiers = []string{"Mod+", "Alt+", "Shift+"}

// ShortcutSettings holds the keys the user chose for each action. Actions it leaves out keep
// their default keys; an action with no keys has been turned off. The frontend names the
// actions and their defaults, so here they are only checked for form.
type ShortcutSettings struct {
	Bindings map[string][]string
}

func (manager *Manager) GetShortcuts(ctx context.Context) (ShortcutSettings, error) {
	value, err := manager.store.Setting(ctx, shortcutsSettingKey)
	if err != nil {
		return ShortcutSettings{}, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return ShortcutSettings{Bindings: map[string][]string{}}, nil
	}
	var bindings map[string][]string
	if err := json.Unmarshal([]byte(value), &bindings); err != nil || validateShortcuts(bindings) != nil {
		return ShortcutSettings{}, fmt.Errorf("invalid saved shortcuts %q", value)
	}
	return ShortcutSettings{Bindings: normalizeShortcuts(bindings)}, nil
}

func (manager *Manager) SaveShortcuts(ctx context.Context, request ShortcutSettings) (ShortcutSettings, error) {
	if err := validateShortcuts(request.Bindings); err != nil {
		return ShortcutSettings{}, err
	}
	bindings := normalizeShortcuts(request.Bindings)
	value, err := json.Marshal(bindings)
	if err != nil {
		return ShortcutSettings{}, err
	}
	if err := manager.store.SaveSetting(ctx, shortcutsSettingKey, string(value)); err != nil {
		return ShortcutSettings{}, err
	}
	return ShortcutSettings{Bindings: bindings}, nil
}

// normalizeShortcuts copies the bindings, giving a turned off action an empty list rather than nil.
func normalizeShortcuts(bindings map[string][]string) map[string][]string {
	result := make(map[string][]string, len(bindings))
	for action, keys := range bindings {
		result[action] = append([]string{}, keys...)
	}
	return result
}

func validateShortcuts(bindings map[string][]string) error {
	if len(bindings) > MaxShortcutActions {
		return ErrInvalidShortcuts
	}
	for _, action := range slices.Sorted(maps.Keys(bindings)) {
		keys := bindings[action]
		if !shortcutActionPattern.MatchString(action) || len(keys) > MaxShortcutsPerAction {
			return ErrInvalidShortcuts
		}
		for i, key := range keys {
			if !validShortcut(key) || slices.Contains(keys[:i], key) {
				return ErrInvalidShortcuts
			}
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
