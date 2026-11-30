package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestMCPSettingsDefaultToEnabled(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetMCP(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.MCPSettings{Enabled: true}, got)
}

func TestMCPSettingsPersist(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveMCP(t.Context(), settings.MCPSettings{Enabled: false})

	require.NoError(t, err)
	assert.Equal(t, settings.MCPSettings{Enabled: false}, saved)
	assert.Equal(t, "false", store.values[settings.MCPEnabledSettingKey])
	loaded, err := manager.GetMCP(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestMCPSettingsRejectInvalidSavedValue(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.MCPEnabledSettingKey] = "maybe"

	_, err := manager.GetMCP(t.Context())

	assert.ErrorContains(t, err, "invalid saved MCP setting")
}
