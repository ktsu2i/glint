package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

const appearanceIconSettingKey = "appearance.icon"

// lightIconSuffix marks the icons that draw the mark in the accent color on a
// white tile instead of on the accent's dark tile.
const lightIconSuffix = "-light"

var ErrInvalidIcon = errors.New("icon must be an accent, optionally with -light, or an icon from the gallery")

// Icon names an app icon artwork. The basic icons are named after their
// accent: the accent alone for the dark tile, or the accent followed by -light
// for the white tile. Every other icon comes from the gallery.
type Icon string

// galleryIcons lists the icons of the gallery beyond the basic ones.
var galleryIcons = map[Icon]struct{}{
	"ajisai": {}, "aurora": {}, "autumn": {}, "candlelight": {}, "chocolate": {}, "clay-cobalt": {},
	"clay-coral": {}, "clay-ember": {}, "clay-evergreen": {}, "clay-graphite": {}, "clay-violet": {},
	"concrete": {}, "copper-foil": {}, "cork": {}, "cross-stitch": {}, "diamond": {}, "e-ink": {},
	"emerald": {}, "forest": {}, "frost": {}, "gift": {}, "ginkgo": {}, "glass-cobalt": {},
	"glass-coral": {}, "glass-ember": {}, "glass-evergreen": {}, "glass-graphite": {},
	"glass-violet": {}, "glitch": {}, "gold-foil": {}, "gradient-cobalt": {}, "gradient-coral": {},
	"gradient-ember": {}, "gradient-evergreen": {}, "gradient-graphite": {}, "gradient-violet": {},
	"halftone": {}, "halloween": {}, "hanabi": {}, "holo": {}, "honey": {}, "isometric": {},
	"jelly": {}, "knit": {}, "koinobori": {}, "lava": {}, "lcd": {}, "leather": {}, "letterpress": {},
	"linocut": {}, "liquid-chrome": {}, "marble": {}, "matcha": {}, "mosaic": {}, "neon-cobalt": {},
	"neon-coral": {}, "neon-ember": {}, "neon-evergreen": {}, "neon-graphite": {}, "neon-violet": {},
	"new-leaves": {}, "new-year": {}, "obsidian": {}, "ocean": {}, "origami": {}, "outline": {},
	"papercut": {}, "pixel": {}, "pop": {}, "porcelain": {}, "riso": {}, "ruby": {}, "sakura": {},
	"sea-glass": {}, "silver-foil": {}, "snow": {}, "stained-glass": {}, "stitched": {}, "sumi": {},
	"sunset": {}, "terminal": {}, "terrazzo": {}, "tsukimi": {}, "ume": {}, "vaporwave": {},
	"velvet": {}, "walnut": {}, "watermelon": {}, "wireframe": {},
}

func (icon Icon) Valid() bool {
	if _, ok := galleryIcons[icon]; ok {
		return true
	}
	return Accent(strings.TrimSuffix(string(icon), lightIconSuffix)).Valid()
}

// IconSettings holds the app icon. It is picked apart from the theme.
type IconSettings struct {
	Icon Icon `json:"icon"`
}

type SaveIconSettingsRequest struct {
	Icon Icon `json:"icon"`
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
		return IconSettings{Icon: Icon(theme.Accent)}, nil
	}
	icon := Icon(value)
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
