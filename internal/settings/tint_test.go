package settings_test

import (
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestTintSettingsDefaultToOff(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetTint(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.TintSettings{Enabled: false}, got)
}

func TestTintSettingsPersist(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveTint(t.Context(), settings.TintSettings{Enabled: true})

	require.NoError(t, err)
	assert.Equal(t, settings.TintSettings{Enabled: true}, saved)
	assert.Equal(t, "true", store.values[settings.AppearanceTintSettingKey])
	loaded, err := manager.GetTint(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestTintSettingsRejectInvalidSavedValue(t *testing.T) {
	manager, store := newTestManager()
	store.values[settings.AppearanceTintSettingKey] = "maybe"

	_, err := manager.GetTint(t.Context())

	assert.ErrorContains(t, err, "invalid saved tint setting")
}

func TestTintSettingsReportStoreErrors(t *testing.T) {
	manager, store := newTestManager()
	store.err = errors.New("disk full")

	_, err := manager.GetTint(t.Context())
	require.EqualError(t, err, "disk full")
	_, err = manager.SaveTint(t.Context(), settings.TintSettings{Enabled: true})
	assert.EqualError(t, err, "disk full")
}
