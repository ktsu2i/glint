package app

import (
	"context"
	"log/slog"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/settings"
)

// themeBackgrounds holds the light --ambient-base of each theme in global.css.
var themeBackgrounds = map[settings.Accent]application.RGBA{
	settings.AccentEvergreen: application.NewRGB(231, 235, 233),
	settings.AccentViolet:    application.NewRGB(233, 232, 236),
	settings.AccentEmber:     application.NewRGB(237, 234, 230),
	settings.AccentCobalt:    application.NewRGB(231, 233, 236),
	settings.AccentCoral:     application.NewRGB(238, 232, 232),
	settings.AccentGraphite:  application.NewRGB(234, 234, 234),
}

// MainWindowBackground returns the color the main window shows before the page
// paints: the light background of the saved theme, or evergreen's when it
// cannot be read.
func MainWindowBackground(ctx context.Context, manager *settings.Manager) application.RGBA {
	saved, err := manager.GetAccent(ctx)
	if err != nil {
		slog.Warn("use the default window background", "error", err)
		return themeBackgrounds[settings.AccentEvergreen]
	}
	return themeBackgrounds[saved.Accent]
}
