package settings

import (
	"context"
	"fmt"
	"strconv"
	"strings"
)

const readerBarsShowOnOpenSettingKey = "reader.showBarsOnOpen"

// ReaderBarsSettings controls whether the reader's top and bottom bars are shown when a book opens.
type ReaderBarsSettings struct {
	ShowOnOpen bool
}

func (manager *Manager) GetReaderBars(ctx context.Context) (ReaderBarsSettings, error) {
	value, err := manager.store.Setting(ctx, readerBarsShowOnOpenSettingKey)
	if err != nil {
		return ReaderBarsSettings{}, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return ReaderBarsSettings{ShowOnOpen: true}, nil
	}
	show, err := strconv.ParseBool(value)
	if err != nil {
		return ReaderBarsSettings{}, fmt.Errorf("invalid saved reader bars setting %q", value)
	}
	return ReaderBarsSettings{ShowOnOpen: show}, nil
}

func (manager *Manager) SaveReaderBars(ctx context.Context, request ReaderBarsSettings) (ReaderBarsSettings, error) {
	if err := manager.store.SaveSetting(ctx, readerBarsShowOnOpenSettingKey, strconv.FormatBool(request.ShowOnOpen)); err != nil {
		return ReaderBarsSettings{}, err
	}
	return request, nil
}
