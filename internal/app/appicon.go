package app

import (
	"context"
	"embed"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/ktsu2i/glint/internal/settings"
)

// accentIconFiles holds every app icon except evergreen, which is the icon
// built into the app bundle: the dark tile of each accent and the white tile
// (-light) of all six as PNG, and the icons of the gallery as HEIC, which
// keeps their textures small. scripts/generate-app-icons.mjs renders the
// gallery icons.
//
//go:embed appicons/*.png appicons/*.heic
var accentIconFiles embed.FS

// bundleCustomIconFile is the file Finder writes into a folder, an app
// bundle included, when it is given a custom icon.
const bundleCustomIconFile = "Icon\r"

// iconSurface changes the icon macOS shows for Glint. A nil image restores the
// icon built into the app bundle.
type iconSurface interface {
	SetDockIcon(png []byte)
	SetBundleIcon(bundlePath string, png []byte) error
}

// AccentAppIcon keeps the app icon in the reader's accent color: the Dock tile
// while Glint runs, and the custom icon of the app bundle so Finder,
// Launchpad, and the Dock show it after Glint quits.
type AccentAppIcon struct {
	surface    iconSurface
	bundlePath string
}

func newAccentAppIcon(surface iconSurface, executable string) *AccentAppIcon {
	return &AccentAppIcon{surface: surface, bundlePath: appBundlePath(executable)}
}

// appBundlePath returns the .app bundle that holds the executable, or "" when
// it does not run from a bundle (go run, wails3 dev, tests).
func appBundlePath(executable string) string {
	contents := filepath.Dir(filepath.Dir(executable))
	bundle := filepath.Dir(contents)
	if filepath.Base(contents) != "Contents" || filepath.Ext(bundle) != ".app" {
		return ""
	}
	return bundle
}

// accentIcon returns the image for an icon, or nil for evergreen and anything
// unknown, which use the icon built into the bundle.
func accentIcon(accent string) []byte {
	if accent == string(settings.AccentEvergreen) || !settings.Icon(accent).Valid() {
		return nil
	}
	// Every valid icon but evergreen has an embedded image in one of the formats.
	data, err := accentIconFiles.ReadFile("appicons/" + accent + ".png")
	if err != nil {
		data, _ = accentIconFiles.ReadFile("appicons/" + accent + ".heic")
	}
	return data
}

// Apply switches the icon to the accent the reader has just picked.
func (i *AccentAppIcon) Apply(accent string) {
	image := accentIcon(accent)
	i.surface.SetDockIcon(image)
	i.setBundleIcon(image)
}

// Restore puts the saved accent's icon back at launch. Replacing the app
// bundle, as an update does, drops its custom icon, so the bundle icon is set
// again when it is missing, and removed when the accent is evergreen.
func (i *AccentAppIcon) Restore(accent string) {
	image := accentIcon(accent)
	if image != nil {
		i.surface.SetDockIcon(image)
	}
	if i.bundlePath == "" {
		return
	}
	_, err := os.Stat(filepath.Join(i.bundlePath, bundleCustomIconFile))
	hasCustomIcon := err == nil
	if hasCustomIcon == (image != nil) {
		return
	}
	i.setBundleIcon(image)
}

func (i *AccentAppIcon) setBundleIcon(image []byte) {
	if i.bundlePath == "" {
		return
	}
	if err := i.surface.SetBundleIcon(i.bundlePath, image); err != nil {
		slog.Warn("set app bundle icon", "error", err)
	}
}

type accentIconRestorer interface {
	Restore(accent string)
}

// RestoreAccentAppIcon applies the saved app icon at launch.
func RestoreAccentAppIcon(ctx context.Context, manager *settings.Manager, icon accentIconRestorer) {
	saved, err := manager.GetIcon(ctx)
	if err != nil {
		slog.Warn("restore app icon", "error", err)
		return
	}
	icon.Restore(string(saved.Icon))
}
