package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestShortcutHintsDefaultToShown(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetShortcutHints(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ShortcutHintsSettings{Show: true}, got)
}

func TestShortcutHintsPersist(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveShortcutHints(t.Context(), settings.ShortcutHintsSettings{Show: false})

	require.NoError(t, err)
	assert.Equal(t, settings.ShortcutHintsSettings{Show: false}, saved)
	assert.Equal(t, "false", store.values[settings.ShortcutHintsShowSettingKey])
	loaded, err := manager.GetShortcutHints(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)

	_, err = manager.SaveShortcutHints(t.Context(), settings.ShortcutHintsSettings{Show: true})
	require.NoError(t, err)
	loaded, err = manager.GetShortcutHints(t.Context())
	require.NoError(t, err)
	assert.Equal(t, settings.ShortcutHintsSettings{Show: true}, loaded)
}

func TestShortcutHintsRejectInvalidSavedValue(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.ShortcutHintsShowSettingKey] = "sometimes"

	_, err := manager.GetShortcutHints(t.Context())

	assert.ErrorContains(t, err, "invalid saved shortcut hints setting")
}
