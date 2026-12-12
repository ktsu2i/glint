package settings_test

import (
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestReaderSettingsDefault(t *testing.T) {
	manager, _ := newTestManager()

	got, err := manager.GetReader(t.Context())

	require.NoError(t, err)
	assert.Equal(t, settings.ReaderSettings{
		EPUBFontScale:  settings.DefaultEPUBFontScale,
		EPUBFont:       settings.EPUBFontOriginal,
		EPUBLineHeight: settings.EPUBSpacingNormal,
		EPUBMargin:     settings.EPUBSpacingNormal,
	}, got)
}

func validReaderSettings() settings.ReaderSettings {
	return settings.ReaderSettings{
		EPUBFontScale:  settings.DefaultEPUBFontScale,
		EPUBFont:       settings.EPUBFontOriginal,
		EPUBLineHeight: settings.EPUBSpacingNormal,
		EPUBMargin:     settings.EPUBSpacingNormal,
	}
}

func TestReaderSettingsPersist(t *testing.T) {
	manager, store := newTestManager()

	request := settings.ReaderSettings{
		EPUBFontScale:  140,
		EPUBFont:       settings.EPUBFontSerif,
		EPUBLineHeight: settings.EPUBSpacingWide,
		EPUBMargin:     settings.EPUBSpacingNarrow,
	}
	saved, err := manager.SaveReader(t.Context(), request)

	require.NoError(t, err)
	assert.Equal(t, request, saved)
	assert.Equal(t, "140", store.values[settings.ReaderEPUBFontScaleSettingKey])
	assert.Equal(t, "serif", store.values[settings.ReaderEPUBFontSettingKey])
	assert.Equal(t, "wide", store.values[settings.ReaderEPUBLineHeightSettingKey])
	assert.Equal(t, "narrow", store.values[settings.ReaderEPUBMarginSettingKey])
	loaded, err := manager.GetReader(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestReaderSettingsAcceptFontScaleBounds(t *testing.T) {
	manager, _ := newTestManager()

	for _, scale := range []int{settings.MinEPUBFontScale, settings.MaxEPUBFontScale} {
		request := validReaderSettings()
		request.EPUBFontScale = scale
		saved, err := manager.SaveReader(t.Context(), request)
		require.NoError(t, err)
		assert.Equal(t, scale, saved.EPUBFontScale)
	}
}

func TestReaderSettingsRejectInvalidValues(t *testing.T) {
	manager, store := newTestManager()

	for _, change := range []func(*settings.ReaderSettings){
		func(r *settings.ReaderSettings) { r.EPUBFontScale = settings.MinEPUBFontScale - 1 },
		func(r *settings.ReaderSettings) { r.EPUBFontScale = settings.MaxEPUBFontScale + 1 },
		func(r *settings.ReaderSettings) { r.EPUBFont = "comic" },
		func(r *settings.ReaderSettings) { r.EPUBLineHeight = "" },
		func(r *settings.ReaderSettings) { r.EPUBMargin = "huge" },
	} {
		request := validReaderSettings()
		change(&request)
		_, err := manager.SaveReader(t.Context(), request)
		assert.ErrorIs(t, err, settings.ErrInvalidReaderSettings)
	}
	assert.Empty(t, store.values)

	store.values[settings.ReaderEPUBFontScaleSettingKey] = "huge"
	_, err := manager.GetReader(t.Context())
	assert.ErrorContains(t, err, "invalid saved EPUB font scale")
}

func TestReaderSettingsRejectInvalidSavedChoices(t *testing.T) {
	for _, key := range []string{
		settings.ReaderEPUBFontSettingKey,
		settings.ReaderEPUBLineHeightSettingKey,
		settings.ReaderEPUBMarginSettingKey,
	} {
		manager, store := newTestManager()
		store.values[key] = "sometimes"

		_, err := manager.GetReader(t.Context())

		assert.ErrorContains(t, err, key)
	}
}

func TestReaderSettingsPropagateReadErrorsOfEachChoice(t *testing.T) {
	for _, key := range []string{
		settings.ReaderEPUBFontSettingKey,
		settings.ReaderEPUBLineHeightSettingKey,
		settings.ReaderEPUBMarginSettingKey,
	} {
		manager, store := newTestManager()
		failure := errors.New("settings storage unavailable")
		store.readErrs = map[string]error{key: failure}

		_, err := manager.GetReader(t.Context())

		assert.ErrorIs(t, err, failure, key)
	}
}
