package settings

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

const (
	readerEPUBFontScaleSettingKey  = "reader.epubFontScale"
	readerEPUBFontSettingKey       = "reader.epubFont"
	readerEPUBLineHeightSettingKey = "reader.epubLineHeight"
	readerEPUBMarginSettingKey     = "reader.epubMargin"
)

const (
	MinEPUBFontScale     = 80
	MaxEPUBFontScale     = 200
	DefaultEPUBFontScale = 100
)

var ErrInvalidReaderSettings = errors.New("invalid reader settings")

// EPUBFont is the typeface EPUB text is shown in; original keeps the book's own fonts.
type EPUBFont string

const (
	EPUBFontOriginal EPUBFont = "original"
	EPUBFontSerif    EPUBFont = "serif"
	EPUBFontSans     EPUBFont = "sans"
)

func (font EPUBFont) Valid() bool {
	return font == EPUBFontOriginal || font == EPUBFontSerif || font == EPUBFontSans
}

// EPUBSpacing is a three-step choice for line height and page margins.
type EPUBSpacing string

const (
	EPUBSpacingNarrow EPUBSpacing = "narrow"
	EPUBSpacingNormal EPUBSpacing = "normal"
	EPUBSpacingWide   EPUBSpacing = "wide"
)

func (spacing EPUBSpacing) Valid() bool {
	return spacing == EPUBSpacingNarrow || spacing == EPUBSpacingNormal || spacing == EPUBSpacingWide
}

type ReaderSettings struct {
	EPUBFontScale  int
	EPUBFont       EPUBFont
	EPUBLineHeight EPUBSpacing
	EPUBMargin     EPUBSpacing
}

func defaultReaderSettings() ReaderSettings {
	return ReaderSettings{
		EPUBFontScale:  DefaultEPUBFontScale,
		EPUBFont:       EPUBFontOriginal,
		EPUBLineHeight: EPUBSpacingNormal,
		EPUBMargin:     EPUBSpacingNormal,
	}
}

func (manager *Manager) GetReader(ctx context.Context) (ReaderSettings, error) {
	result := defaultReaderSettings()
	scale, err := manager.store.Setting(ctx, readerEPUBFontScaleSettingKey)
	if err != nil {
		return ReaderSettings{}, err
	}
	if scale = strings.TrimSpace(scale); scale != "" {
		value, err := strconv.Atoi(scale)
		if err != nil || !validEPUBFontScale(value) {
			return ReaderSettings{}, fmt.Errorf("invalid saved EPUB font scale %q", scale)
		}
		result.EPUBFontScale = value
	}
	if result.EPUBFont, err = savedChoice(ctx, manager, readerEPUBFontSettingKey, result.EPUBFont); err != nil {
		return ReaderSettings{}, err
	}
	if result.EPUBLineHeight, err = savedChoice(ctx, manager, readerEPUBLineHeightSettingKey, result.EPUBLineHeight); err != nil {
		return ReaderSettings{}, err
	}
	if result.EPUBMargin, err = savedChoice(ctx, manager, readerEPUBMarginSettingKey, result.EPUBMargin); err != nil {
		return ReaderSettings{}, err
	}
	return result, nil
}

func (manager *Manager) SaveReader(ctx context.Context, request ReaderSettings) (ReaderSettings, error) {
	if !validEPUBFontScale(request.EPUBFontScale) || !request.EPUBFont.Valid() ||
		!request.EPUBLineHeight.Valid() || !request.EPUBMargin.Valid() {
		return ReaderSettings{}, ErrInvalidReaderSettings
	}
	values := []struct{ key, value string }{
		{readerEPUBFontScaleSettingKey, strconv.Itoa(request.EPUBFontScale)},
		{readerEPUBFontSettingKey, string(request.EPUBFont)},
		{readerEPUBLineHeightSettingKey, string(request.EPUBLineHeight)},
		{readerEPUBMarginSettingKey, string(request.EPUBMargin)},
	}
	for _, setting := range values {
		if err := manager.store.SaveSetting(ctx, setting.key, setting.value); err != nil {
			return ReaderSettings{}, err
		}
	}
	return request, nil
}

func validEPUBFontScale(value int) bool {
	return value >= MinEPUBFontScale && value <= MaxEPUBFontScale
}

// savedChoice reads a saved choice, keeping fallback when nothing has been saved yet.
func savedChoice[T interface {
	~string
	Valid() bool
}](ctx context.Context, manager *Manager, key string, fallback T) (T, error) {
	value, err := manager.store.Setting(ctx, key)
	if err != nil {
		return fallback, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return fallback, nil
	}
	choice := T(value)
	if !choice.Valid() {
		return fallback, fmt.Errorf("invalid saved %s %q", key, value)
	}
	return choice, nil
}
