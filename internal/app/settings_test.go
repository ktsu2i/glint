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
	assert.Equal(t, ReaderSettings{EPUBFontScale: 100, EPUBLayout: "spread"}, reader)

	saved, err := service.SaveReaderSettings(ReaderSettings{EPUBFontScale: 130, EPUBLayout: "single"})
	require.NoError(t, err)
	assert.Equal(t, ReaderSettings{EPUBFontScale: 130, EPUBLayout: "single"}, saved)
	reader, err = service.GetReaderSettings()
	require.NoError(t, err)
	assert.Equal(t, saved, reader)

	_, err = service.SaveReaderSettings(ReaderSettings{EPUBFontScale: 999, EPUBLayout: "single"})
	assert.EqualError(t, err, "The text size or page layout is invalid.")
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

func TestSettingsServiceRoundTripsPDFSettings(t *testing.T) {
	h := newHarness(t)
	service := NewSettingsService(h.settings, nil)
	_, err := service.GetPDFSettings()
	require.ErrorIs(t, err, errNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	pdf, err := service.GetPDFSettings()
	require.NoError(t, err)
	assert.Equal(t, PDFSettings{DefaultLayout: "single"}, pdf)

	saved, err := service.SavePDFSettings(PDFSettings{DefaultLayout: "spread"})
	require.NoError(t, err)
	assert.Equal(t, PDFSettings{DefaultLayout: "spread"}, saved)
	pdf, err = service.GetPDFSettings()
	require.NoError(t, err)
	assert.Equal(t, saved, pdf)

	h.useJapanese()
	_, err = service.SavePDFSettings(PDFSettings{DefaultLayout: "scroll"})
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
