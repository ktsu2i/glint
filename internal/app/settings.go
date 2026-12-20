package app

import (
	"errors"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/settings"
)

type AppearanceSettings struct {
	Theme string `json:"theme"`
}

type SaveAppearanceSettingsRequest struct {
	Theme string `json:"theme"`
}

type AccentSettings struct {
	Accent string `json:"accent"`
}

type SaveAccentSettingsRequest struct {
	Accent string `json:"accent"`
}

type IconSettings struct {
	Icon string `json:"icon"`
}

type SaveIconSettingsRequest struct {
	Icon string `json:"icon"`
}

type LanguageSettings struct {
	Language string `json:"language"`
}

type SaveLanguageSettingsRequest struct {
	Language string `json:"language"`
}

type LibrarySettings struct {
	SortOrder string `json:"sortOrder"`
}

type ReaderSettings struct {
	EPUBFontScale  int    `json:"epubFontScale"`
	EPUBFont       string `json:"epubFont"`
	EPUBLineHeight string `json:"epubLineHeight"`
	EPUBMargin     string `json:"epubMargin"`
}

type ReaderBarsSettings struct {
	ShowOnOpen bool `json:"showOnOpen"`
}

type PageLayoutSettings struct {
	DefaultLayout string `json:"defaultLayout"`
}

type ReadAloudSettings struct {
	Voice         string  `json:"voice"`
	JapaneseVoice string  `json:"japaneseVoice"`
	Rate          float64 `json:"rate"`
}

// ShortcutSettings maps an action to the key the user chose for it, empty for none. Actions
// left out keep their default key.
type ShortcutSettings struct {
	Bindings map[string]string `json:"bindings"`
}

// ShortcutHintsSettings says whether buttons show the keys of their shortcuts.
type ShortcutHintsSettings struct {
	Show bool `json:"show"`
}

const (
	appearanceChangedEvent    = "settings:appearance-changed"
	accentChangedEvent        = "settings:accent-changed"
	iconChangedEvent          = "settings:icon-changed"
	languageChangedEvent      = "settings:language-changed"
	readerChangedEvent        = "settings:reader-changed"
	readAloudChangedEvent     = "settings:read-aloud-changed"
	libraryChangedEvent       = "settings:library-changed"
	shortcutsChangedEvent     = "settings:shortcuts-changed"
	shortcutHintsChangedEvent = "settings:shortcut-hints-changed"
)

type eventEmitter interface {
	Emit(name string, data ...any) bool
}

var _ eventEmitter = (*application.EventManager)(nil)

type accentIconApplier interface {
	Apply(accent string)
}

var _ accentIconApplier = (*AccentAppIcon)(nil)

type SettingsService struct {
	base
	settings        *settings.Manager
	icon            accentIconApplier
	openIconGallery func()
	text            localizer
	events          eventEmitter
	executable      func() (string, error)
}

// NewSettingsService serves the settings. openIconGallery shows the window of
// app icons; nil leaves OpenIconGallery doing nothing.
func NewSettingsService(manager *settings.Manager, events eventEmitter, icon accentIconApplier, openIconGallery func()) *SettingsService {
	return &SettingsService{
		settings:        manager,
		icon:            icon,
		openIconGallery: openIconGallery,
		text:            localizer{settings: manager},
		events:          events,
		executable:      defaultExecutable,
	}
}

func (s *SettingsService) emit(name string, data any) {
	if s.events != nil {
		s.events.Emit(name, data)
	}
}

func (s *SettingsService) GetAppearanceSettings() (AppearanceSettings, error) {
	if !s.ready() {
		return AppearanceSettings{}, errNotReady
	}
	saved, err := s.settings.GetAppearance(s.ctx)
	if err != nil {
		return AppearanceSettings{}, err
	}
	return AppearanceSettings{Theme: string(saved.Theme)}, nil
}

func (s *SettingsService) SaveAppearanceSettings(request SaveAppearanceSettingsRequest) (AppearanceSettings, error) {
	if !s.ready() {
		return AppearanceSettings{}, errNotReady
	}
	saved, err := s.settings.SaveAppearance(s.ctx, settings.SaveAppearanceSettingsRequest{
		Theme: settings.Theme(request.Theme),
	})
	if errors.Is(err, settings.ErrInvalidTheme) {
		return AppearanceSettings{}, s.text.error(s.ctx,
			"Mode must be light, dark, or system.",
			"モードは light、dark、system のいずれかを指定してください。",
		)
	}
	if err != nil {
		return AppearanceSettings{}, err
	}
	result := AppearanceSettings{Theme: string(saved.Theme)}
	s.emit(appearanceChangedEvent, result)
	return result, nil
}

func (s *SettingsService) GetAccentSettings() (AccentSettings, error) {
	if !s.ready() {
		return AccentSettings{}, errNotReady
	}
	saved, err := s.settings.GetAccent(s.ctx)
	if err != nil {
		return AccentSettings{}, err
	}
	return AccentSettings{Accent: string(saved.Accent)}, nil
}

func (s *SettingsService) SaveAccentSettings(request SaveAccentSettingsRequest) (AccentSettings, error) {
	if !s.ready() {
		return AccentSettings{}, errNotReady
	}
	saved, err := s.settings.SaveAccent(s.ctx, settings.SaveAccentSettingsRequest{
		Accent: settings.Accent(request.Accent),
	})
	if errors.Is(err, settings.ErrInvalidAccent) {
		return AccentSettings{}, s.text.error(s.ctx,
			"Theme must be evergreen, violet, ember, cobalt, coral, or graphite.",
			"テーマは evergreen、violet、ember、cobalt、coral、graphite のいずれかを指定してください。",
		)
	}
	if err != nil {
		return AccentSettings{}, err
	}
	result := AccentSettings{Accent: string(saved.Accent)}
	s.emit(accentChangedEvent, result)
	return result, nil
}

func (s *SettingsService) GetIconSettings() (IconSettings, error) {
	if !s.ready() {
		return IconSettings{}, errNotReady
	}
	saved, err := s.settings.GetIcon(s.ctx)
	if err != nil {
		return IconSettings{}, err
	}
	return IconSettings{Icon: string(saved.Icon)}, nil
}

func (s *SettingsService) SaveIconSettings(request SaveIconSettingsRequest) (IconSettings, error) {
	if !s.ready() {
		return IconSettings{}, errNotReady
	}
	saved, err := s.settings.SaveIcon(s.ctx, settings.SaveIconSettingsRequest{
		Icon: settings.Icon(request.Icon),
	})
	if errors.Is(err, settings.ErrInvalidIcon) {
		return IconSettings{}, s.text.error(s.ctx,
			"Choose an icon from the gallery.",
			"ギャラリーにあるアイコンを選んでください。",
		)
	}
	if err != nil {
		return IconSettings{}, err
	}
	result := IconSettings{Icon: string(saved.Icon)}
	if s.icon != nil {
		s.icon.Apply(result.Icon)
	}
	s.emit(iconChangedEvent, result)
	return result, nil
}

// OpenIconGallery shows the gallery of app icons, or brings it to the front.
func (s *SettingsService) OpenIconGallery() {
	if s.openIconGallery != nil {
		s.openIconGallery()
	}
}

func (s *SettingsService) GetLanguageSettings() (LanguageSettings, error) {
	if !s.ready() {
		return LanguageSettings{}, errNotReady
	}
	saved, err := s.settings.GetLanguage(s.ctx)
	if err != nil {
		return LanguageSettings{}, err
	}
	return LanguageSettings{Language: string(saved.Language)}, nil
}

func (s *SettingsService) SaveLanguageSettings(request SaveLanguageSettingsRequest) (LanguageSettings, error) {
	if !s.ready() {
		return LanguageSettings{}, errNotReady
	}
	saved, err := s.settings.SaveLanguage(s.ctx, settings.SaveLanguageSettingsRequest{
		Language: settings.Language(request.Language),
	})
	if errors.Is(err, settings.ErrInvalidLanguage) {
		return LanguageSettings{}, s.text.error(s.ctx,
			"Language must be en or ja.",
			"言語は en または ja を指定してください。",
		)
	}
	if err != nil {
		return LanguageSettings{}, err
	}
	result := LanguageSettings{Language: string(saved.Language)}
	s.emit(languageChangedEvent, result)
	return result, nil
}

func (s *SettingsService) GetReaderSettings() (ReaderSettings, error) {
	if !s.ready() {
		return ReaderSettings{}, errNotReady
	}
	saved, err := s.settings.GetReader(s.ctx)
	if err != nil {
		return ReaderSettings{}, err
	}
	return toReaderSettings(saved), nil
}

func (s *SettingsService) SaveReaderSettings(request ReaderSettings) (ReaderSettings, error) {
	if !s.ready() {
		return ReaderSettings{}, errNotReady
	}
	saved, err := s.settings.SaveReader(s.ctx, settings.ReaderSettings{
		EPUBFontScale:  request.EPUBFontScale,
		EPUBFont:       settings.EPUBFont(request.EPUBFont),
		EPUBLineHeight: settings.EPUBSpacing(request.EPUBLineHeight),
		EPUBMargin:     settings.EPUBSpacing(request.EPUBMargin),
	})
	if errors.Is(err, settings.ErrInvalidReaderSettings) {
		return ReaderSettings{}, s.text.error(s.ctx,
			"The text settings are invalid.",
			"文字の表示設定が不正です。",
		)
	}
	if err != nil {
		return ReaderSettings{}, err
	}
	result := toReaderSettings(saved)
	s.emit(readerChangedEvent, result)
	return result, nil
}

func toReaderSettings(saved settings.ReaderSettings) ReaderSettings {
	return ReaderSettings{
		EPUBFontScale:  saved.EPUBFontScale,
		EPUBFont:       string(saved.EPUBFont),
		EPUBLineHeight: string(saved.EPUBLineHeight),
		EPUBMargin:     string(saved.EPUBMargin),
	}
}

func (s *SettingsService) GetReaderBarsSettings() (ReaderBarsSettings, error) {
	if !s.ready() {
		return ReaderBarsSettings{}, errNotReady
	}
	saved, err := s.settings.GetReaderBars(s.ctx)
	if err != nil {
		return ReaderBarsSettings{}, err
	}
	return ReaderBarsSettings{ShowOnOpen: saved.ShowOnOpen}, nil
}

func (s *SettingsService) SaveReaderBarsSettings(request ReaderBarsSettings) (ReaderBarsSettings, error) {
	if !s.ready() {
		return ReaderBarsSettings{}, errNotReady
	}
	saved, err := s.settings.SaveReaderBars(s.ctx, settings.ReaderBarsSettings{ShowOnOpen: request.ShowOnOpen})
	if err != nil {
		return ReaderBarsSettings{}, err
	}
	return ReaderBarsSettings{ShowOnOpen: saved.ShowOnOpen}, nil
}

func (s *SettingsService) GetPageLayoutSettings() (PageLayoutSettings, error) {
	if !s.ready() {
		return PageLayoutSettings{}, errNotReady
	}
	saved, err := s.settings.GetPageLayout(s.ctx)
	if err != nil {
		return PageLayoutSettings{}, err
	}
	return PageLayoutSettings{DefaultLayout: string(saved.DefaultLayout)}, nil
}

// SavePageLayoutSettings saves the default page layout and resets per-book layouts.
func (s *SettingsService) SavePageLayoutSettings(request PageLayoutSettings) (PageLayoutSettings, error) {
	if !s.ready() {
		return PageLayoutSettings{}, errNotReady
	}
	saved, err := s.settings.SavePageLayout(s.ctx, settings.PageLayoutSettings{
		DefaultLayout: settings.PageLayout(request.DefaultLayout),
	})
	if errors.Is(err, settings.ErrInvalidPageLayout) {
		return PageLayoutSettings{}, s.text.error(s.ctx,
			"The page layout must be single page or spread.",
			"ページレイアウトは片開きか両開きを指定してください。",
		)
	}
	if err != nil {
		return PageLayoutSettings{}, err
	}
	return PageLayoutSettings{DefaultLayout: string(saved.DefaultLayout)}, nil
}

func (s *SettingsService) GetLibrarySettings() (LibrarySettings, error) {
	if !s.ready() {
		return LibrarySettings{}, errNotReady
	}
	saved, err := s.settings.GetLibrary(s.ctx)
	if err != nil {
		return LibrarySettings{}, err
	}
	return LibrarySettings{SortOrder: string(saved.SortOrder)}, nil
}

func (s *SettingsService) SaveLibrarySettings(request LibrarySettings) (LibrarySettings, error) {
	if !s.ready() {
		return LibrarySettings{}, errNotReady
	}
	saved, err := s.settings.SaveLibrary(s.ctx, settings.LibrarySettings{
		SortOrder: settings.LibrarySortOrder(request.SortOrder),
	})
	if errors.Is(err, settings.ErrInvalidLibrarySortOrder) {
		return LibrarySettings{}, s.text.error(s.ctx,
			"The sort order must be recent, added, title, or progress.",
			"並び順は recent、added、title、progress のいずれかを指定してください。",
		)
	}
	if err != nil {
		return LibrarySettings{}, err
	}
	result := LibrarySettings{SortOrder: string(saved.SortOrder)}
	s.emit(libraryChangedEvent, result)
	return result, nil
}

func (s *SettingsService) GetReadAloudSettings() (ReadAloudSettings, error) {
	if !s.ready() {
		return ReadAloudSettings{}, errNotReady
	}
	saved, err := s.settings.GetReadAloud(s.ctx)
	if err != nil {
		return ReadAloudSettings{}, err
	}
	return readAloudDTO(saved), nil
}

func (s *SettingsService) SaveReadAloudSettings(request ReadAloudSettings) (ReadAloudSettings, error) {
	if !s.ready() {
		return ReadAloudSettings{}, errNotReady
	}
	saved, err := s.settings.SaveReadAloud(s.ctx, settings.ReadAloudSettings{
		Voice:         request.Voice,
		JapaneseVoice: request.JapaneseVoice,
		Rate:          request.Rate,
	})
	if errors.Is(err, settings.ErrInvalidReadAloudSettings) {
		return ReadAloudSettings{}, s.text.error(s.ctx,
			"The read aloud settings are invalid.",
			"読み上げの設定が不正です。",
		)
	}
	if err != nil {
		return ReadAloudSettings{}, err
	}
	result := readAloudDTO(saved)
	s.emit(readAloudChangedEvent, result)
	return result, nil
}

func readAloudDTO(saved settings.ReadAloudSettings) ReadAloudSettings {
	return ReadAloudSettings{Voice: saved.Voice, JapaneseVoice: saved.JapaneseVoice, Rate: saved.Rate}
}

func (s *SettingsService) GetShortcutSettings() (ShortcutSettings, error) {
	if !s.ready() {
		return ShortcutSettings{}, errNotReady
	}
	saved, err := s.settings.GetShortcuts(s.ctx)
	if err != nil {
		return ShortcutSettings{}, err
	}
	return ShortcutSettings{Bindings: saved.Bindings}, nil
}

func (s *SettingsService) SaveShortcutSettings(request ShortcutSettings) (ShortcutSettings, error) {
	if !s.ready() {
		return ShortcutSettings{}, errNotReady
	}
	saved, err := s.settings.SaveShortcuts(s.ctx, settings.ShortcutSettings{Bindings: request.Bindings})
	if errors.Is(err, settings.ErrInvalidShortcuts) {
		return ShortcutSettings{}, s.text.error(s.ctx,
			"The keyboard shortcuts are invalid.",
			"キーボードショートカットの設定が不正です。",
		)
	}
	if err != nil {
		return ShortcutSettings{}, err
	}
	result := ShortcutSettings{Bindings: saved.Bindings}
	s.emit(shortcutsChangedEvent, result)
	return result, nil
}

func (s *SettingsService) GetShortcutHintsSettings() (ShortcutHintsSettings, error) {
	if !s.ready() {
		return ShortcutHintsSettings{}, errNotReady
	}
	saved, err := s.settings.GetShortcutHints(s.ctx)
	if err != nil {
		return ShortcutHintsSettings{}, err
	}
	return ShortcutHintsSettings{Show: saved.Show}, nil
}

func (s *SettingsService) SaveShortcutHintsSettings(request ShortcutHintsSettings) (ShortcutHintsSettings, error) {
	if !s.ready() {
		return ShortcutHintsSettings{}, errNotReady
	}
	saved, err := s.settings.SaveShortcutHints(s.ctx, settings.ShortcutHintsSettings{Show: request.Show})
	if err != nil {
		return ShortcutHintsSettings{}, err
	}
	result := ShortcutHintsSettings{Show: saved.Show}
	s.emit(shortcutHintsChangedEvent, result)
	return result, nil
}
