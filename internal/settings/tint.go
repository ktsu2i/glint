package settings

import (
	"context"
	"fmt"
	"strconv"
	"strings"
)

const appearanceTintSettingKey = "appearance.tint"

// TintSettings controls whether the accent color also tints the background.
// It is off by default, so the library and reader stay on neutral surfaces.
type TintSettings struct {
	Enabled bool
}

func (manager *Manager) GetTint(ctx context.Context) (TintSettings, error) {
	value, err := manager.store.Setting(ctx, appearanceTintSettingKey)
	if err != nil {
		return TintSettings{}, err
	}
	if value = strings.TrimSpace(value); value == "" {
		return TintSettings{}, nil
	}
	enabled, err := strconv.ParseBool(value)
	if err != nil {
		return TintSettings{}, fmt.Errorf("invalid saved tint setting %q", value)
	}
	return TintSettings{Enabled: enabled}, nil
}

func (manager *Manager) SaveTint(ctx context.Context, request TintSettings) (TintSettings, error) {
	if err := manager.store.SaveSetting(ctx, appearanceTintSettingKey, strconv.FormatBool(request.Enabled)); err != nil {
		return TintSettings{}, err
	}
	return request, nil
}
