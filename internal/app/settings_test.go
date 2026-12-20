package app_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
)

func TestSettingsServiceRoundTripsAndLocalizesErrors(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := app.NewSettingsService(h.settings, emitter, nil, nil)
	_, err := service.GetLanguageSettings()
	require.ErrorIs(t, err, app.ErrNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	appearance, err := service.SaveAppearanceSettings(app.SaveAppearanceSettingsRequest{Theme: "dark"})
	require.NoError(t, err)
	assert.Equal(t, "dark", appearance.Theme)
	appearance, err = service.GetAppearanceSettings()
	require.NoError(t, err)
	assert.Equal(t, "dark", appearance.Theme)
	_, err = service.SaveAppearanceSettings(app.SaveAppearanceSettingsRequest{Theme: "sepia"})
	assert.EqualError(t, err, "Mode must be light, dark, or system.")

	assert.Equal(t, []emittedEvent{
		{name: "settings:appearance-changed", data: app.AppearanceSettings{Theme: "dark"}},
	}, emitter.events)

	accent, err := service.GetAccentSettings()
	require.NoError(t, err)
	assert.Equal(t, "evergreen", accent.Accent)
	accent, err = service.SaveAccentSettings(app.SaveAccentSettingsRequest{Accent: "ember"})
	require.NoError(t, err)
	assert.Equal(t, "ember", accent.Accent)
	accent, err = service.GetAccentSettings()
	require.NoError(t, err)
	assert.Equal(t, "ember", accent.Accent)
	_, err = service.SaveAccentSettings(app.SaveAccentSettingsRequest{Accent: "teal"})
	assert.EqualError(t, err, "Theme must be evergreen, violet, ember, cobalt, coral, or graphite.")
	assert.Equal(t, []emittedEvent{
		{name: "settings:appearance-changed", data: app.AppearanceSettings{Theme: "dark"}},
		{name: "settings:accent-changed", data: app.AccentSettings{Accent: "ember"}},
	}, emitter.events)

	language, err := service.SaveLanguageSettings(app.SaveLanguageSettingsRequest{Language: "ja"})
	require.NoError(t, err)
	assert.Equal(t, "ja", language.Language)
	language, err = service.GetLanguageSettings()
	require.NoError(t, err)
	assert.Equal(t, "ja", language.Language)
	_, err = service.SaveLanguageSettings(app.SaveLanguageSettingsRequest{Language: "fr"})
	assert.EqualError(t, err, "言語は en または ja を指定してください。")
	assert.Equal(t, []emittedEvent{
		{name: "settings:appearance-changed", data: app.AppearanceSettings{Theme: "dark"}},
		{name: "settings:accent-changed", data: app.AccentSettings{Accent: "ember"}},
		{name: "settings:language-changed", data: app.LanguageSettings{Language: "ja"}},
	}, emitter.events)
}

func TestSettingsServiceSavesWithoutAnEmitter(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	appearance, err := service.SaveAppearanceSettings(app.SaveAppearanceSettingsRequest{Theme: "light"})
	require.NoError(t, err)
	assert.Equal(t, "light", appearance.Theme)
}

func TestSettingsServiceRoundTripsReaderSettings(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil, nil)
	_, err := service.GetReaderSettings()
	require.ErrorIs(t, err, app.ErrNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	reader, err := service.GetReaderSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ReaderSettings{
		EPUBFontScale: 100, EPUBFont: "original", EPUBLineHeight: "normal", EPUBMargin: "normal",
	}, reader)

	request := app.ReaderSettings{
		EPUBFontScale: 130, EPUBFont: "sans", EPUBLineHeight: "narrow", EPUBMargin: "wide",
	}
	saved, err := service.SaveReaderSettings(request)
	require.NoError(t, err)
	assert.Equal(t, request, saved)
	reader, err = service.GetReaderSettings()
	require.NoError(t, err)
	assert.Equal(t, saved, reader)

	request.EPUBFontScale = 999
	_, err = service.SaveReaderSettings(request)
	assert.EqualError(t, err, "The text settings are invalid.")
}

func TestSettingsServiceRoundTripsLibrarySettings(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil, nil)
	_, err := service.GetLibrarySettings()
	require.ErrorIs(t, err, app.ErrNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	library, err := service.GetLibrarySettings()
	require.NoError(t, err)
	assert.Equal(t, app.LibrarySettings{SortOrder: "recent"}, library)

	saved, err := service.SaveLibrarySettings(app.LibrarySettings{SortOrder: "progress"})
	require.NoError(t, err)
	assert.Equal(t, app.LibrarySettings{SortOrder: "progress"}, saved)
	library, err = service.GetLibrarySettings()
	require.NoError(t, err)
	assert.Equal(t, saved, library)

	h.useJapanese()
	_, err = service.SaveLibrarySettings(app.LibrarySettings{SortOrder: "size"})
	assert.EqualError(t, err, "並び順は recent、added、title、progress のいずれかを指定してください。")
}

func TestSettingsServiceRoundTripsReaderBarsSettings(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	bars, err := service.GetReaderBarsSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ReaderBarsSettings{ShowOnOpen: true}, bars)

	saved, err := service.SaveReaderBarsSettings(app.ReaderBarsSettings{ShowOnOpen: false})
	require.NoError(t, err)
	assert.Equal(t, app.ReaderBarsSettings{ShowOnOpen: false}, saved)
	bars, err = service.GetReaderBarsSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ReaderBarsSettings{ShowOnOpen: false}, bars)
}

func TestSettingsServiceRoundTripsPageLayoutSettings(t *testing.T) {
	h := newHarness(t)
	service := app.NewSettingsService(h.settings, nil, nil, nil)
	_, err := service.GetPageLayoutSettings()
	require.ErrorIs(t, err, app.ErrNotReady)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	layout, err := service.GetPageLayoutSettings()
	require.NoError(t, err)
	assert.Equal(t, app.PageLayoutSettings{DefaultLayout: "single"}, layout)

	saved, err := service.SavePageLayoutSettings(app.PageLayoutSettings{DefaultLayout: "spread"})
	require.NoError(t, err)
	assert.Equal(t, app.PageLayoutSettings{DefaultLayout: "spread"}, saved)
	layout, err = service.GetPageLayoutSettings()
	require.NoError(t, err)
	assert.Equal(t, saved, layout)

	h.useJapanese()
	_, err = service.SavePageLayoutSettings(app.PageLayoutSettings{DefaultLayout: "scroll"})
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
	service := app.NewSettingsService(h.settings, nil, nil, nil)
	tests := []struct {
		name string
		call func() error
	}{
		{"get appearance", func() error { _, err := service.GetAppearanceSettings(); return err }},
		{"save appearance", func() error {
			_, err := service.SaveAppearanceSettings(app.SaveAppearanceSettingsRequest{Theme: "dark"})
			return err
		}},
		{"get accent", func() error { _, err := service.GetAccentSettings(); return err }},
		{"save accent", func() error {
			_, err := service.SaveAccentSettings(app.SaveAccentSettingsRequest{Accent: "violet"})
			return err
		}},
		{"get icon", func() error { _, err := service.GetIconSettings(); return err }},
		{"save icon", func() error {
			_, err := service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "coral"})
			return err
		}},
		{"get language", func() error { _, err := service.GetLanguageSettings(); return err }},
		{"save language", func() error {
			_, err := service.SaveLanguageSettings(app.SaveLanguageSettingsRequest{Language: "ja"})
			return err
		}},
		{"get reader", func() error { _, err := service.GetReaderSettings(); return err }},
		{"save reader", func() error {
			_, err := service.SaveReaderSettings(app.ReaderSettings{
				EPUBFontScale: 100, EPUBFont: "original", EPUBLineHeight: "normal", EPUBMargin: "normal",
			})
			return err
		}},
		{"get reader bars", func() error { _, err := service.GetReaderBarsSettings(); return err }},
		{"save reader bars", func() error {
			_, err := service.SaveReaderBarsSettings(app.ReaderBarsSettings{ShowOnOpen: false})
			return err
		}},
		{"get page layout", func() error { _, err := service.GetPageLayoutSettings(); return err }},
		{"save page layout", func() error {
			_, err := service.SavePageLayoutSettings(app.PageLayoutSettings{DefaultLayout: "single"})
			return err
		}},
		{"get library", func() error { _, err := service.GetLibrarySettings(); return err }},
		{"save library", func() error {
			_, err := service.SaveLibrarySettings(app.LibrarySettings{SortOrder: "recent"})
			return err
		}},
		{"get read aloud", func() error { _, err := service.GetReadAloudSettings(); return err }},
		{"save read aloud", func() error {
			_, err := service.SaveReadAloudSettings(app.ReadAloudSettings{Rate: 1})
			return err
		}},
		{"get shortcuts", func() error { _, err := service.GetShortcutSettings(); return err }},
		{"save shortcuts", func() error {
			_, err := service.SaveShortcutSettings(app.ShortcutSettings{})
			return err
		}},
		{"get shortcut hints", func() error { _, err := service.GetShortcutHintsSettings(); return err }},
		{"save shortcut hints", func() error {
			_, err := service.SaveShortcutHintsSettings(app.ShortcutHintsSettings{Show: false})
			return err
		}},
	}
	for _, test := range tests {
		assert.ErrorIs(t, test.call(), app.ErrNotReady, test.name)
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
	assert.Equal(t, "English", app.Text(t.Context(), "English", "日本語"))
}

func TestSettingsServiceRoundTripsReadAloudAndAnnouncesIt(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := app.NewSettingsService(h.settings, emitter, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	readAloud, err := service.GetReadAloudSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ReadAloudSettings{Voice: "", Rate: 1}, readAloud)
	request := app.ReadAloudSettings{
		Voice:         "com.apple.voice.compact.en-US.Samantha",
		JapaneseVoice: "glint:chibi:yamato",
		Rate:          1.5,
	}
	readAloud, err = service.SaveReadAloudSettings(request)
	require.NoError(t, err)
	assert.Equal(t, request, readAloud)
	readAloud, err = service.GetReadAloudSettings()
	require.NoError(t, err)
	assert.Equal(t, request, readAloud)

	_, err = service.SaveReadAloudSettings(app.ReadAloudSettings{Rate: 4})
	require.EqualError(t, err, "The read aloud settings are invalid.")
	h.useJapanese()
	_, err = service.SaveReadAloudSettings(app.ReadAloudSettings{Rate: 4})
	require.EqualError(t, err, "読み上げの設定が不正です。")
	assert.Equal(t, []emittedEvent{
		{name: "settings:read-aloud-changed", data: request},
	}, emitter.events)
}

func TestSettingsServiceAnnouncesReaderAndLibraryChanges(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := app.NewSettingsService(h.settings, emitter, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	reader := app.ReaderSettings{EPUBFontScale: 120, EPUBFont: "serif", EPUBLineHeight: "wide", EPUBMargin: "narrow"}
	_, err := service.SaveReaderSettings(reader)
	require.NoError(t, err)
	_, err = service.SaveLibrarySettings(app.LibrarySettings{SortOrder: "title"})
	require.NoError(t, err)
	_, err = service.GetReaderSettings()
	require.NoError(t, err)
	_, err = service.GetLibrarySettings()
	require.NoError(t, err)

	assert.Equal(t, []emittedEvent{
		{name: "settings:reader-changed", data: reader},
		{name: "settings:library-changed", data: app.LibrarySettings{SortOrder: "title"}},
	}, emitter.events)
}

func TestSettingsServiceRoundTripsShortcutsAndAnnouncesThem(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := app.NewSettingsService(h.settings, emitter, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	shortcuts, err := service.GetShortcutSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ShortcutSettings{Bindings: map[string]string{}}, shortcuts)
	request := app.ShortcutSettings{Bindings: map[string]string{
		"reader.nextPage": "Space",
		"library.addBook": "",
	}}
	shortcuts, err = service.SaveShortcutSettings(request)
	require.NoError(t, err)
	assert.Equal(t, request, shortcuts)
	shortcuts, err = service.GetShortcutSettings()
	require.NoError(t, err)
	assert.Equal(t, request, shortcuts)

	invalid := app.ShortcutSettings{Bindings: map[string]string{"reader.nextPage": "Mod+"}}
	_, err = service.SaveShortcutSettings(invalid)
	require.EqualError(t, err, "The keyboard shortcuts are invalid.")
	h.useJapanese()
	_, err = service.SaveShortcutSettings(invalid)
	require.EqualError(t, err, "キーボードショートカットの設定が不正です。")
	assert.Equal(t, []emittedEvent{
		{name: "settings:shortcuts-changed", data: request},
	}, emitter.events)
}

func TestSettingsServiceRoundTripsShortcutHintsAndAnnouncesThem(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := app.NewSettingsService(h.settings, emitter, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	hints, err := service.GetShortcutHintsSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ShortcutHintsSettings{Show: true}, hints)
	hints, err = service.SaveShortcutHintsSettings(app.ShortcutHintsSettings{Show: false})
	require.NoError(t, err)
	assert.Equal(t, app.ShortcutHintsSettings{Show: false}, hints)
	hints, err = service.GetShortcutHintsSettings()
	require.NoError(t, err)
	assert.Equal(t, app.ShortcutHintsSettings{Show: false}, hints)
	assert.Equal(t, []emittedEvent{
		{name: "settings:shortcut-hints-changed", data: app.ShortcutHintsSettings{Show: false}},
	}, emitter.events)
}
