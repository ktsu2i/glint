package app

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestSettingsServiceRoundTripsAndLocalizesErrors(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := NewSettingsService(h.settings, emitter)
	_, err := service.GetLanguageSettings()
	require.ErrorIs(t, err, errNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	appearance, err := service.SaveAppearanceSettings(SaveAppearanceSettingsRequest{Theme: "dark"})
	require.NoError(t, err)
	assert.Equal(t, "dark", appearance.Theme)
	appearance, err = service.GetAppearanceSettings()
	require.NoError(t, err)
	assert.Equal(t, "dark", appearance.Theme)
	_, err = service.SaveAppearanceSettings(SaveAppearanceSettingsRequest{Theme: "sepia"})
	assert.EqualError(t, err, "Theme must be light, dark, or system.")

	assert.Equal(t, []emittedEvent{
		{name: "settings:appearance-changed", data: AppearanceSettings{Theme: "dark"}},
	}, emitter.events)

	language, err := service.SaveLanguageSettings(SaveLanguageSettingsRequest{Language: "ja"})
	require.NoError(t, err)
	assert.Equal(t, "ja", language.Language)
	language, err = service.GetLanguageSettings()
	require.NoError(t, err)
	assert.Equal(t, "ja", language.Language)
	_, err = service.SaveLanguageSettings(SaveLanguageSettingsRequest{Language: "fr"})
	assert.EqualError(t, err, "言語は en または ja を指定してください。")
	assert.Equal(t, []emittedEvent{
		{name: "settings:appearance-changed", data: AppearanceSettings{Theme: "dark"}},
		{name: "settings:language-changed", data: LanguageSettings{Language: "ja"}},
	}, emitter.events)
}

func TestSettingsServiceSavesWithoutAnEmitter(t *testing.T) {
	h := newHarness(t)
	service := NewSettingsService(h.settings, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	appearance, err := service.SaveAppearanceSettings(SaveAppearanceSettingsRequest{Theme: "light"})
	require.NoError(t, err)
	assert.Equal(t, "light", appearance.Theme)
}

func TestSettingsServiceRoundTripsReaderSettings(t *testing.T) {
	h := newHarness(t)
	service := NewSettingsService(h.settings, nil)
	_, err := service.GetReaderSettings()
	require.ErrorIs(t, err, errNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	reader, err := service.GetReaderSettings()
	require.NoError(t, err)
	assert.Equal(t, ReaderSettings{EPUBFontScale: 100}, reader)

	saved, err := service.SaveReaderSettings(ReaderSettings{EPUBFontScale: 130})
	require.NoError(t, err)
	assert.Equal(t, ReaderSettings{EPUBFontScale: 130}, saved)
	reader, err = service.GetReaderSettings()
	require.NoError(t, err)
	assert.Equal(t, saved, reader)

	_, err = service.SaveReaderSettings(ReaderSettings{EPUBFontScale: 999})
	assert.EqualError(t, err, "The text size is invalid.")
}

func TestSettingsServiceRoundTripsLibrarySettings(t *testing.T) {
	h := newHarness(t)
	service := NewSettingsService(h.settings, nil)
	_, err := service.GetLibrarySettings()
	require.ErrorIs(t, err, errNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	library, err := service.GetLibrarySettings()
	require.NoError(t, err)
	assert.Equal(t, LibrarySettings{SortOrder: "recent"}, library)

	saved, err := service.SaveLibrarySettings(LibrarySettings{SortOrder: "progress"})
	require.NoError(t, err)
	assert.Equal(t, LibrarySettings{SortOrder: "progress"}, saved)
	library, err = service.GetLibrarySettings()
	require.NoError(t, err)
	assert.Equal(t, saved, library)

	h.useJapanese()
	_, err = service.SaveLibrarySettings(LibrarySettings{SortOrder: "size"})
	assert.EqualError(t, err, "並び順は recent、added、title、progress のいずれかを指定してください。")
}

func TestSettingsServiceRoundTripsPageLayoutSettings(t *testing.T) {
	h := newHarness(t)
	service := NewSettingsService(h.settings, nil)
	_, err := service.GetPageLayoutSettings()
	require.ErrorIs(t, err, errNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	layout, err := service.GetPageLayoutSettings()
	require.NoError(t, err)
	assert.Equal(t, PageLayoutSettings{DefaultLayout: "single"}, layout)

	saved, err := service.SavePageLayoutSettings(PageLayoutSettings{DefaultLayout: "spread"})
	require.NoError(t, err)
	assert.Equal(t, PageLayoutSettings{DefaultLayout: "spread"}, saved)
	layout, err = service.GetPageLayoutSettings()
	require.NoError(t, err)
	assert.Equal(t, saved, layout)

	h.useJapanese()
	_, err = service.SavePageLayoutSettings(PageLayoutSettings{DefaultLayout: "scroll"})
	assert.EqualError(t, err, "ページレイアウトは片開きか両開きを指定してください。")
}

type emittedEvent struct {
	name string
	data any
}

type fakeEmitter struct {
	events []emittedEvent
}

func (f *fakeEmitter) Emit(name string, data ...any) bool {
	var payload any
	if len(data) == 1 {
		payload = data[0]
	}
	f.events = append(f.events, emittedEvent{name: name, data: payload})
	return false
}

func TestSettingsHandlersReportReadinessAndStorageFailures(t *testing.T) {
	h := newHarness(t)
	service := NewSettingsService(h.settings, nil)
	tests := []struct {
		name string
		call func() error
	}{
		{"get appearance", func() error { _, err := service.GetAppearanceSettings(); return err }},
		{"save appearance", func() error {
			_, err := service.SaveAppearanceSettings(SaveAppearanceSettingsRequest{Theme: "dark"})
			return err
		}},
		{"get language", func() error { _, err := service.GetLanguageSettings(); return err }},
		{"save language", func() error {
			_, err := service.SaveLanguageSettings(SaveLanguageSettingsRequest{Language: "ja"})
			return err
		}},
		{"get reader", func() error { _, err := service.GetReaderSettings(); return err }},
		{"save reader", func() error { _, err := service.SaveReaderSettings(ReaderSettings{EPUBFontScale: 100}); return err }},
		{"get page layout", func() error { _, err := service.GetPageLayoutSettings(); return err }},
		{"save page layout", func() error {
			_, err := service.SavePageLayoutSettings(PageLayoutSettings{DefaultLayout: "single"})
			return err
		}},
		{"get library", func() error { _, err := service.GetLibrarySettings(); return err }},
		{"save library", func() error { _, err := service.SaveLibrarySettings(LibrarySettings{SortOrder: "recent"}); return err }},
	}
	for _, test := range tests {
		assert.ErrorIs(t, test.call(), errNotReady, test.name)
	}
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))
	require.NoError(t, h.store.Close())
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			assert.ErrorContains(t, test.call(), "database is closed")
		})
	}
}

func TestLocalizerWithoutSettingsUsesEnglish(t *testing.T) {
	assert.Equal(t, "English", (localizer{}).text(t.Context(), "English", "日本語"))
}
