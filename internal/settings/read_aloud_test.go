package settings_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestReadAloudSettingsDefaultToAutomaticVoiceAtNormalSpeed(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetReadAloud(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ReadAloudSettings{Voice: "", JapaneseVoice: "", Rate: 1}, got)
}

func TestReadAloudSettingsPersist(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveReadAloud(t.Context(), settings.ReadAloudSettings{
		Voice:         "  com.apple.voice.compact.en-US.Samantha ",
		JapaneseVoice: " glint:chibi:yamato ",
		Rate:          1.25,
	})

	require.NoError(t, err)
	want := settings.ReadAloudSettings{
		Voice:         "com.apple.voice.compact.en-US.Samantha",
		JapaneseVoice: "glint:chibi:yamato",
		Rate:          1.25,
	}
	assert.Equal(t, want, saved)
	assert.Equal(t, "com.apple.voice.compact.en-US.Samantha", store.values[settings.ReadAloudVoiceSettingKey])
	assert.Equal(t, "glint:chibi:yamato", store.values[settings.ReadAloudJapaneseVoiceKey])
	assert.Equal(t, "1.25", store.values[settings.ReadAloudRateSettingKey])
	loaded, err := manager.GetReadAloud(t.Context())
	require.NoError(t, err)
	assert.Equal(t, want, loaded)
}

func TestReadAloudSettingsRejectInvalidRequests(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SaveReadAloud(t.Context(), settings.ReadAloudSettings{Rate: 3})
	require.ErrorIs(t, err, settings.ErrInvalidReadAloudSettings)
	_, err = manager.SaveReadAloud(t.Context(), settings.ReadAloudSettings{
		Voice: strings.Repeat("v", settings.MaxReadAloudVoiceLength+1),
		Rate:  1,
	})
	require.ErrorIs(t, err, settings.ErrInvalidReadAloudSettings)
	_, err = manager.SaveReadAloud(t.Context(), settings.ReadAloudSettings{
		JapaneseVoice: strings.Repeat("v", settings.MaxReadAloudVoiceLength+1),
		Rate:          1,
	})
	require.ErrorIs(t, err, settings.ErrInvalidReadAloudSettings)
	assert.Empty(t, store.values)
}

func TestReadAloudSettingsRejectInvalidSavedRate(t *testing.T) {
	for _, value := range []string{"fast", "2"} {
		manager, store := newTestManager()
		store.values[settings.ReadAloudRateSettingKey] = value

		_, err := manager.GetReadAloud(t.Context())

		assert.ErrorContains(t, err, "invalid saved read aloud rate")
	}
}

func TestReadAloudSettingsReportStoreErrors(t *testing.T) {
	failure := errors.New("disk full")
	for _, key := range []string{
		settings.ReadAloudVoiceSettingKey,
		settings.ReadAloudJapaneseVoiceKey,
		settings.ReadAloudRateSettingKey,
	} {
		manager, store := newTestManager()
		store.readErrs = map[string]error{key: failure}

		_, err := manager.GetReadAloud(t.Context())

		require.ErrorIs(t, err, failure)
	}

	manager, store := newTestManager()
	store.err = failure
	_, err := manager.SaveReadAloud(t.Context(), settings.ReadAloudSettings{Rate: 1})
	require.ErrorIs(t, err, failure)

	for _, key := range []string{settings.ReadAloudJapaneseVoiceKey, settings.ReadAloudRateSettingKey} {
		manager, store := newTestManager()
		store.writeErrs = map[string]error{key: failure}
		_, err := manager.SaveReadAloud(t.Context(), settings.ReadAloudSettings{Rate: 1})
		assert.ErrorIs(t, err, failure)
	}
}
