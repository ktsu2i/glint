package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

const appearanceIconSettingKey = "appearance.icon"

var ErrInvalidIcon = errors.New("icon must be evergreen, violet, ember, cobalt, coral or graphite")

// IconSettings holds the app icon, named after the accent of its artwork. It
// is picked apart from the theme.
type IconSettings struct {
	Icon Accent `json:"icon"`
}

type SaveIconSettingsRequest struct {
	Icon Accent `json:"icon"`
}

// GetIcon returns the saved icon. Until one is saved, the icon is the theme's:
// installs from before the icon had its own setting kept it in the theme.
func (manager *Manager) GetIcon(ctx context.Context) (IconSettings, error) {
	value, err := manager.store.Setting(ctx, appearanceIconSettingKey)
	if err != nil {
		return IconSettings{}, err
	}
	if strings.TrimSpace(value) == "" {
		theme, err := manager.GetAccent(ctx)
		if err != nil {
			return IconSettings{}, err
		}
		return IconSettings{Icon: theme.Accent}, nil
	}
	icon := Accent(value)
	if !icon.Valid() {
		return IconSettings{}, fmt.Errorf("invalid saved icon %q", value)
	}
	return IconSettings{Icon: icon}, nil
}

func (manager *Manager) SaveIcon(ctx context.Context, request SaveIconSettingsRequest) (IconSettings, error) {
	if !request.Icon.Valid() {
		return IconSettings{}, ErrInvalidIcon
	}
	if err := manager.store.SaveSetting(ctx, appearanceIconSettingKey, string(request.Icon)); err != nil {
		return IconSettings{}, err
	}
	return IconSettings{Icon: request.Icon}, nil
}

// pinIcon saves the icon the theme shows while no icon is saved, so that
// picking another theme leaves the icon alone. A broken saved theme pins
// nothing.
func (manager *Manager) pinIcon(ctx context.Context) error {
	value, err := manager.store.Setting(ctx, appearanceIconSettingKey)
	if err != nil {
		return err
	}
	if strings.TrimSpace(value) != "" {
		return nil
	}
	theme, err := manager.GetAccent(ctx)
	if err != nil {
		return nil //nolint:nilerr // a broken theme has no icon worth keeping
	}
	return manager.store.SaveSetting(ctx, appearanceIconSettingKey, string(theme.Accent))
}
