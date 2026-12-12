package settings_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/settings"
)

func TestMainWindowStateIsMissingBeforeTheFirstSave(t *testing.T) {
	manager, _ := newTestManager()

	_, ok, err := manager.GetMainWindowState(t.Context())

	require.NoError(t, err)
	assert.False(t, ok)
}

func TestMainWindowStateRoundTrips(t *testing.T) {
	manager, _ := newTestManager()
	state := settings.WindowState{
		Bounds:     settings.WindowBounds{X: -1200, Y: 40, Width: 1280, Height: 820},
		Maximised:  true,
		Fullscreen: false,
	}

	require.NoError(t, manager.SaveMainWindowState(t.Context(), state))
	loaded, ok, err := manager.GetMainWindowState(t.Context())

	require.NoError(t, err)
	assert.True(t, ok)
	assert.Equal(t, state, loaded)
}

func TestMainWindowStateRejectsEmptyBounds(t *testing.T) {
	manager, store := newTestManager()

	for _, bounds := range []settings.WindowBounds{{Width: 0, Height: 700}, {Width: 1100, Height: 0}} {
		err := manager.SaveMainWindowState(t.Context(), settings.WindowState{Bounds: bounds})
		assert.ErrorIs(t, err, settings.ErrInvalidWindowSize)
	}
	assert.NotContains(t, store.values, settings.MainWindowSettingKey)
}

func TestMainWindowStateRejectsBrokenSavedValue(t *testing.T) {
	manager, store := newTestManager()

	store.values[settings.MainWindowSettingKey] = "{"
	_, _, err := manager.GetMainWindowState(t.Context())
	assert.ErrorContains(t, err, "invalid saved window state")

	store.values[settings.MainWindowSettingKey] = `{"bounds":{"width":-1,"height":10}}`
	_, _, err = manager.GetMainWindowState(t.Context())
	assert.ErrorIs(t, err, settings.ErrInvalidWindowSize)
}

func TestPlaceWindow(t *testing.T) {
	primary := settings.Screen{WorkArea: settings.WindowBounds{X: 0, Y: 25, Width: 1512, Height: 920}, Primary: true}
	external := settings.Screen{WorkArea: settings.WindowBounds{X: 1512, Y: -300, Width: 2560, Height: 1415}}
	tests := []struct {
		name    string
		bounds  settings.WindowBounds
		screens []settings.Screen
		want    settings.WindowBounds
	}{
		{
			name:    "keeps a window that fits on its screen",
			bounds:  settings.WindowBounds{X: 100, Y: 80, Width: 1200, Height: 800},
			screens: []settings.Screen{primary, external},
			want:    settings.WindowBounds{X: 100, Y: 80, Width: 1200, Height: 800},
		},
		{
			name:    "keeps a window on the external screen",
			bounds:  settings.WindowBounds{X: 2000, Y: -200, Width: 1800, Height: 1100},
			screens: []settings.Screen{primary, external},
			want:    settings.WindowBounds{X: 2000, Y: -200, Width: 1800, Height: 1100},
		},
		{
			name:    "centres a window whose screen is gone on the primary screen",
			bounds:  settings.WindowBounds{X: 2000, Y: -200, Width: 1800, Height: 1100},
			screens: []settings.Screen{primary},
			want:    settings.WindowBounds{X: 0, Y: 25, Width: 1512, Height: 920},
		},
		{
			name:    "centres a small window whose screen is gone",
			bounds:  settings.WindowBounds{X: 3000, Y: 0, Width: 1100, Height: 720},
			screens: []settings.Screen{primary},
			want:    settings.WindowBounds{X: 206, Y: 125, Width: 1100, Height: 720},
		},
		{
			name:    "moves a window that hangs over the edge back inside",
			bounds:  settings.WindowBounds{X: 1000, Y: 600, Width: 1200, Height: 800},
			screens: []settings.Screen{primary},
			want:    settings.WindowBounds{X: 312, Y: 145, Width: 1200, Height: 800},
		},
		{
			name:    "uses the screen the window overlaps the most",
			bounds:  settings.WindowBounds{X: 1300, Y: 100, Width: 1200, Height: 800},
			screens: []settings.Screen{primary, external},
			want:    settings.WindowBounds{X: 1512, Y: 100, Width: 1200, Height: 800},
		},
		{
			name:   "compares overlaps by area",
			bounds: settings.WindowBounds{X: 0, Y: 0, Width: 700, Height: 400},
			screens: []settings.Screen{
				{WorkArea: settings.WindowBounds{X: 0, Y: 300, Width: 400, Height: 500}},
				{WorkArea: settings.WindowBounds{X: 400, Y: 100, Width: 300, Height: 300}},
			},
			want: settings.WindowBounds{X: 400, Y: 100, Width: 300, Height: 300},
		},
		{
			name:    "uses the first listed screen when overlaps tie",
			bounds:  settings.WindowBounds{X: 1212, Y: 100, Width: 600, Height: 800},
			screens: []settings.Screen{primary, {WorkArea: settings.WindowBounds{X: 1512, Y: 25, Width: 1512, Height: 920}}},
			want:    settings.WindowBounds{X: 912, Y: 100, Width: 600, Height: 800},
		},
		{
			name:    "centres on the primary screen wherever it is listed",
			bounds:  settings.WindowBounds{X: 5000, Y: 0, Width: 1100, Height: 720},
			screens: []settings.Screen{external, primary},
			want:    settings.WindowBounds{X: 206, Y: 125, Width: 1100, Height: 720},
		},
		{
			name:    "centres on another screen without a primary one",
			bounds:  settings.WindowBounds{X: 5000, Y: 0, Width: 1100, Height: 720},
			screens: []settings.Screen{{WorkArea: settings.WindowBounds{}}, external},
			want:    settings.WindowBounds{X: 2242, Y: 47, Width: 1100, Height: 720},
		},
		{
			name:    "skips a screen without height when falling back",
			bounds:  settings.WindowBounds{X: 5000, Y: 0, Width: 1100, Height: 720},
			screens: []settings.Screen{{WorkArea: settings.WindowBounds{Width: 1512}}, external},
			want:    settings.WindowBounds{X: 2242, Y: 47, Width: 1100, Height: 720},
		},
		{
			name:    "keeps the bounds without any screen",
			bounds:  settings.WindowBounds{X: 10, Y: 20, Width: 1200, Height: 800},
			screens: nil,
			want:    settings.WindowBounds{X: 10, Y: 20, Width: 1200, Height: 800},
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			assert.Equal(t, test.want, settings.PlaceWindow(test.bounds, test.screens))
		})
	}
}
