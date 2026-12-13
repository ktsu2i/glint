package settings

import (
	"context"
	"fmt"
	"strconv"
	"strings"
)

const shortcutHintsShowSettingKey = "shortcuts.showHints"

// ShortcutHintsSettings controls whether buttons show the keys of their shortcuts.
type ShortcutHintsSettings struct {
	Show bool
}

func (manager *Manager) GetShortcutHints(ctx context.Context) (ShortcutHintsSettings, error) {
	value, err := manager.store.Setting(ctx, shortcutHintsShowSettingKey)
	if err != nil {
		return ShortcutHintsSettings{}, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return ShortcutHintsSettings{Show: true}, nil
	}
	show, err := strconv.ParseBool(value)
	if err != nil {
		return ShortcutHintsSettings{}, fmt.Errorf("invalid saved shortcut hints setting %q", value)
	}
	return ShortcutHintsSettings{Show: show}, nil
}

func (manager *Manager) SaveShortcutHints(ctx context.Context, request ShortcutHintsSettings) (ShortcutHintsSettings, error) {
	if err := manager.store.SaveSetting(ctx, shortcutHintsShowSettingKey, strconv.FormatBool(request.Show)); err != nil {
		return ShortcutHintsSettings{}, err
	}
	return request, nil
}
