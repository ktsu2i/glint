package settings

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

const readerEPUBFontScaleSettingKey = "reader.epubFontScale"

const (
	MinEPUBFontScale     = 80
	MaxEPUBFontScale     = 200
	DefaultEPUBFontScale = 100
)

var ErrInvalidReaderSettings = errors.New("invalid reader settings")

type ReaderSettings struct {
	EPUBFontScale int
}

func (manager *Manager) GetReader(ctx context.Context) (ReaderSettings, error) {
	result := ReaderSettings{EPUBFontScale: DefaultEPUBFontScale}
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
	return result, nil
}

func (manager *Manager) SaveReader(ctx context.Context, request ReaderSettings) (ReaderSettings, error) {
	if !validEPUBFontScale(request.EPUBFontScale) {
		return ReaderSettings{}, ErrInvalidReaderSettings
	}
	if err := manager.store.SaveSetting(ctx, readerEPUBFontScaleSettingKey, strconv.Itoa(request.EPUBFontScale)); err != nil {
		return ReaderSettings{}, err
	}
	return request, nil
}

func validEPUBFontScale(value int) bool {
	return value >= MinEPUBFontScale && value <= MaxEPUBFontScale
}
