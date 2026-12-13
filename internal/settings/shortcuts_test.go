package settings_test

import (
	"fmt"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestShortcutsDefaultToNoChanges(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetShortcuts(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ShortcutSettings{Bindings: map[string]string{}}, got)
}

func TestShortcutsPersist(t *testing.T) {
	manager, store := newTestManager()
	request := settings.ShortcutSettings{Bindings: map[string]string{
		"reader.nextPage":  "Space",
		"reader.zoomIn":    "Mod+Alt+Shift+=",
		"reader.zoomOut":   "Mod+-",
		"library.addBook":  "",
		"reader.fitWidth":  "Mod+2",
		"reader.saveNote":  "Mod+Enter",
		"library.search":   "Mod+K",
		"reader.pageRight": "Shift+L",
		"reader.back":      "Mod++",
	}}

	saved, err := manager.SaveShortcuts(t.Context(), request)

	require.NoError(t, err)
	assert.Equal(t, request, saved)
	assert.Contains(t, store.values[settings.ShortcutsSettingKey], `"library.addBook":""`)
	loaded, err := manager.GetShortcuts(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)

	saved, err = manager.SaveShortcuts(t.Context(), settings.ShortcutSettings{})
	require.NoError(t, err)
	assert.Equal(t, settings.ShortcutSettings{Bindings: map[string]string{}}, saved)
	assert.Equal(t, "{}", store.values[settings.ShortcutsSettingKey])
}

func TestShortcutsRejectInvalidRequests(t *testing.T) {
	tooManyActions := map[string]string{}
	for i := range settings.MaxShortcutActions + 1 {
		tooManyActions[fmt.Sprintf("action%d", i)] = "A"
	}
	tests := map[string]map[string]string{
		"too many actions":   tooManyActions,
		"empty action":       {"": "A"},
		"bad action":         {"Reader next": "A"},
		"modifier only":      {"reader.nextPage": "Mod+"},
		"modifiers in order": {"reader.nextPage": "Shift+Mod+A"},
		"repeated modifier":  {"reader.nextPage": "Mod+Mod+A"},
		"space in key":       {"reader.nextPage": "Page Down"},
		"control in key":     {"reader.nextPage": "\x00"},
		"invalid utf8":       {"reader.nextPage": "\xff"},
		"long key":           {"reader.nextPage": strings.Repeat("A", 25)},
	}
	for name, bindings := range tests {
		t.Run(name, func(t *testing.T) {
			manager, store := newTestManager()

			_, err := manager.SaveShortcuts(t.Context(), settings.ShortcutSettings{Bindings: bindings})

			require.ErrorIs(t, err, settings.ErrInvalidShortcuts)
			assert.NotContains(t, store.values, settings.ShortcutsSettingKey)
		})
	}
}

func TestShortcutsRejectInvalidSavedValues(t *testing.T) {
	for _, value := range []string{"not json", `{"reader.nextPage":["PageDown"]}`, `{"reader.nextPage":"Mod+"}`} {
		manager, store := newTestManager()
		store.values[settings.ShortcutsSettingKey] = value

		_, err := manager.GetShortcuts(t.Context())

		assert.ErrorContains(t, err, "invalid saved shortcuts")
	}
}
