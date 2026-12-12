package app_test

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/settings"
)

var pngSignature = []byte("\x89PNG\r\n\x1a\n")

type iconCall struct {
	target string
	path   string
	png    []byte
}

type fakeIconSurface struct {
	calls     []iconCall
	bundleErr error
}

func (f *fakeIconSurface) SetDockIcon(png []byte) {
	f.calls = append(f.calls, iconCall{target: "dock", png: png})
}

func (f *fakeIconSurface) SetBundleIcon(bundlePath string, png []byte) error {
	f.calls = append(f.calls, iconCall{target: "bundle", path: bundlePath, png: png})
	return f.bundleErr
}

// appBundle makes a Glint.app folder and returns it with the path of its
// executable.
func appBundle(t *testing.T) (string, string) {
	t.Helper()
	bundle := filepath.Join(t.TempDir(), "Glint.app")
	require.NoError(t, os.MkdirAll(filepath.Join(bundle, "Contents", "MacOS"), 0o700))
	return bundle, filepath.Join(bundle, "Contents", "MacOS", "Glint")
}

func TestAccentAppIconAppliesTheAccentToTheDockAndTheBundle(t *testing.T) {
	bundle, executable := appBundle(t)
	surface := &fakeIconSurface{}
	icon := app.NewAccentAppIconOn(surface, executable)

	icon.Apply("ember")

	require.Len(t, surface.calls, 2)
	assert.Equal(t, "dock", surface.calls[0].target)
	assert.Equal(t, pngSignature, surface.calls[0].png[:len(pngSignature)])
	assert.Equal(t, iconCall{target: "bundle", path: bundle, png: surface.calls[0].png}, surface.calls[1])
}

func TestAccentAppIconHasAnIconForEveryAccentButEvergreen(t *testing.T) {
	for _, accent := range []string{
		"violet", "ember", "cobalt", "coral", "graphite",
		"evergreen-light", "violet-light", "ember-light", "cobalt-light", "coral-light", "graphite-light",
	} {
		surface := &fakeIconSurface{}
		app.NewAccentAppIconOn(surface, "").Apply(accent)
		require.Len(t, surface.calls, 1, accent)
		assert.Equal(t, pngSignature, surface.calls[0].png[:len(pngSignature)], accent)
	}
}

func TestAccentAppIconRestoresTheBuiltInIconForEvergreenAndUnknownAccents(t *testing.T) {
	for _, accent := range []string{"evergreen", "teal", "../ember", "teal-light", "ember-dark"} {
		bundle, executable := appBundle(t)
		surface := &fakeIconSurface{}

		app.NewAccentAppIconOn(surface, executable).Apply(accent)

		assert.Equal(t, []iconCall{{target: "dock"}, {target: "bundle", path: bundle}}, surface.calls, accent)
	}
}

func TestAccentAppIconOutsideABundleOnlyChangesTheDock(t *testing.T) {
	for _, executable := range []string{
		"",
		filepath.Join(t.TempDir(), "glint"),
		filepath.Join(t.TempDir(), "Glint", "Contents", "MacOS", "Glint"),
		filepath.Join(t.TempDir(), "Glint.app", "Resources", "MacOS", "Glint"),
	} {
		surface := &fakeIconSurface{}
		icon := app.NewAccentAppIconOn(surface, executable)

		icon.Apply("violet")
		icon.Restore("violet")

		require.Len(t, surface.calls, 2, executable)
		assert.Equal(t, "dock", surface.calls[0].target)
		assert.Equal(t, "dock", surface.calls[1].target)
	}
}

func TestAccentAppIconKeepsGoingWhenTheBundleCannotBeChanged(t *testing.T) {
	_, executable := appBundle(t)
	surface := &fakeIconSurface{bundleErr: errors.New("read-only volume")}

	assert.NotPanics(t, func() { app.NewAccentAppIconOn(surface, executable).Apply("coral") })
	assert.Len(t, surface.calls, 2)
}

func TestAccentAppIconRestoreSetsTheBundleIconOnlyWhenItIsMissing(t *testing.T) {
	bundle, executable := appBundle(t)
	surface := &fakeIconSurface{}
	icon := app.NewAccentAppIconOn(surface, executable)

	icon.Restore("cobalt")
	require.Len(t, surface.calls, 2)
	assert.Equal(t, "dock", surface.calls[0].target)
	assert.Equal(t, "bundle", surface.calls[1].target)
	assert.Equal(t, bundle, surface.calls[1].path)
	assert.NotNil(t, surface.calls[1].png)

	require.NoError(t, os.WriteFile(filepath.Join(bundle, "Icon\r"), nil, 0o600))
	surface.calls = nil
	icon.Restore("cobalt")
	require.Len(t, surface.calls, 1)
	assert.Equal(t, "dock", surface.calls[0].target)
}

func TestAccentAppIconRestoreRemovesTheBundleIconForEvergreen(t *testing.T) {
	bundle, executable := appBundle(t)
	surface := &fakeIconSurface{}
	icon := app.NewAccentAppIconOn(surface, executable)

	icon.Restore("evergreen")
	assert.Empty(t, surface.calls)

	require.NoError(t, os.WriteFile(filepath.Join(bundle, "Icon\r"), nil, 0o600))
	icon.Restore("evergreen")
	assert.Equal(t, []iconCall{{target: "bundle", path: bundle}}, surface.calls)
}

type fakeIconRestorer struct {
	accents []string
}

func (f *fakeIconRestorer) Restore(accent string) {
	f.accents = append(f.accents, accent)
}

func TestRestoreAccentAppIconUsesTheSavedIcon(t *testing.T) {
	h := newHarness(t)
	restorer := &fakeIconRestorer{}

	app.RestoreAccentAppIcon(t.Context(), h.settings, restorer)
	// An install from before the icon had its own setting keeps it in the theme.
	require.NoError(t, h.store.SaveSetting(t.Context(), "appearance.accent", "violet"))
	app.RestoreAccentAppIcon(t.Context(), h.settings, restorer)

	_, err := h.settings.SaveIcon(t.Context(), settings.SaveIconSettingsRequest{Icon: "coral-light"})
	require.NoError(t, err)
	app.RestoreAccentAppIcon(t.Context(), h.settings, restorer)

	assert.Equal(t, []string{"evergreen", "violet", "coral-light"}, restorer.accents)
}

func TestRestoreAccentAppIconSkipsAnUnreadableAccent(t *testing.T) {
	h := newHarness(t)
	require.NoError(t, h.store.SaveSetting(t.Context(), "appearance.accent", "teal"))
	restorer := &fakeIconRestorer{}

	app.RestoreAccentAppIcon(t.Context(), h.settings, restorer)

	assert.Empty(t, restorer.accents)
}

func TestNativeAccentAppIconIsSafeOutsideABundle(t *testing.T) {
	icon := app.NewAccentAppIcon()

	assert.NotPanics(t, func() {
		icon.Apply("graphite")
		icon.Apply("evergreen")
		icon.Restore("ember")
	})
}

type fakeIconApplier struct {
	accents []string
}

func (f *fakeIconApplier) Apply(accent string) {
	f.accents = append(f.accents, accent)
}

func TestSettingsServiceRepaintsTheAppIconOnlyWhenTheIconIsSaved(t *testing.T) {
	h := newHarness(t)
	icon := &fakeIconApplier{}
	service := app.NewSettingsService(h.settings, nil, icon, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	saved, err := service.GetIconSettings()
	require.NoError(t, err)
	assert.Equal(t, "evergreen", saved.Icon)
	_, err = service.SaveAccentSettings(app.SaveAccentSettingsRequest{Accent: "violet"})
	require.NoError(t, err)
	saved, err = service.GetIconSettings()
	require.NoError(t, err)
	assert.Equal(t, "evergreen", saved.Icon)
	saved, err = service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "coral"})
	require.NoError(t, err)
	assert.Equal(t, "coral", saved.Icon)
	saved, err = service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "violet-light"})
	require.NoError(t, err)
	assert.Equal(t, "violet-light", saved.Icon)
	saved, err = service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "gold-foil"})
	require.NoError(t, err)
	assert.Equal(t, "gold-foil", saved.Icon)
	_, err = service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "teal"})
	assert.EqualError(t, err, "Choose an icon from the gallery.")

	assert.Equal(t, []string{"coral", "violet-light", "gold-foil"}, icon.accents)
}

func TestSettingsServiceAnnouncesASavedIcon(t *testing.T) {
	h := newHarness(t)
	emitter := &fakeEmitter{}
	service := app.NewSettingsService(h.settings, emitter, nil, nil)
	require.NoError(t, service.ServiceStartup(t.Context(), application.ServiceOptions{}))

	_, err := service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "neon-ember"})
	require.NoError(t, err)
	_, err = service.SaveIconSettings(app.SaveIconSettingsRequest{Icon: "../neon-ember"})
	require.Error(t, err)

	assert.Equal(t, []emittedEvent{
		{name: "settings:icon-changed", data: app.IconSettings{Icon: "neon-ember"}},
	}, emitter.events)
}

func TestSettingsServiceOpensTheIconGallery(t *testing.T) {
	opened := 0
	service := app.NewSettingsService(newHarness(t).settings, nil, nil, func() { opened++ })

	service.OpenIconGallery()
	service.OpenIconGallery()
	app.NewSettingsService(newHarness(t).settings, nil, nil, nil).OpenIconGallery()

	assert.Equal(t, 2, opened)
}

// heicBrand is where an HEIC file names its brand, after the size of its
// first box.
var heicBrand = []byte("ftypheic")

func TestAccentAppIconHasAnImageForEveryEmbeddedIcon(t *testing.T) {
	files, err := os.ReadDir("appicons")
	require.NoError(t, err)
	gallery := 0
	for _, file := range files {
		name := strings.TrimSuffix(strings.TrimSuffix(file.Name(), ".png"), ".heic")
		surface := &fakeIconSurface{}
		app.NewAccentAppIconOn(surface, "").Apply(name)
		require.Len(t, surface.calls, 1, name)
		require.NotEmpty(t, surface.calls[0].png, name)
		if strings.HasSuffix(file.Name(), ".heic") {
			gallery++
			assert.Equal(t, heicBrand, surface.calls[0].png[4:12], name)
		}
	}
	assert.Equal(t, 89, gallery)
}
