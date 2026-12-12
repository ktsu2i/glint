package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

const appearanceAccentSettingKey = "appearance.accent"

var ErrInvalidAccent = errors.New("accent must be evergreen, violet, ember, cobalt, coral or graphite")

type Accent string

const (
	AccentEvergreen Accent = "evergreen"
	AccentViolet    Accent = "violet"
	AccentEmber     Accent = "ember"
	AccentCobalt    Accent = "cobalt"
	AccentCoral     Accent = "coral"
	AccentGraphite  Accent = "graphite"
)

type AccentSettings struct {
	Accent Accent `json:"accent"`
}

type SaveAccentSettingsRequest struct {
	Accent Accent `json:"accent"`
}

func (manager *Manager) GetAccent(ctx context.Context) (AccentSettings, error) {
	value, err := manager.store.Setting(ctx, appearanceAccentSettingKey)
	if err != nil {
		return AccentSettings{}, err
	}
	if strings.TrimSpace(value) == "" {
		return AccentSettings{Accent: AccentEvergreen}, nil
	}
	accent := Accent(value)
	if !accent.Valid() {
		return AccentSettings{}, fmt.Errorf("invalid saved accent %q", value)
	}
	return AccentSettings{Accent: accent}, nil
}

func (manager *Manager) SaveAccent(ctx context.Context, request SaveAccentSettingsRequest) (AccentSettings, error) {
	if !request.Accent.Valid() {
		return AccentSettings{}, ErrInvalidAccent
	}
	if err := manager.pinIcon(ctx); err != nil {
		return AccentSettings{}, err
	}
	if err := manager.store.SaveSetting(ctx, appearanceAccentSettingKey, string(request.Accent)); err != nil {
		return AccentSettings{}, err
	}
	return AccentSettings{Accent: request.Accent}, nil
}

func (accent Accent) Valid() bool {
	switch accent {
	case AccentEvergreen, AccentViolet, AccentEmber, AccentCobalt, AccentCoral, AccentGraphite:
		return true
	default:
		return false
	}
}
