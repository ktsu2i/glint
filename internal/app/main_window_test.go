package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/settings"
)

type fakeMainWindowStore struct {
	state   settings.WindowState
	ok      bool
	readErr error
	saveErr error
	saved   []settings.WindowState
}

func (f *fakeMainWindowStore) GetMainWindowState(context.Context) (settings.WindowState, bool, error) {
	return f.state, f.ok, f.readErr
}

func (f *fakeMainWindowStore) SaveMainWindowState(_ context.Context, state settings.WindowState) error {
	f.saved = append(f.saved, state)
	return f.saveErr
}

func defaultMainWindowOptions() application.WebviewWindowOptions {
	return application.WebviewWindowOptions{Width: 1440, Height: 900, MinWidth: 1024, MinHeight: 700}
}

func TestMainWindowOptionsKeepDefaultsWithoutSavedState(t *testing.T) {
	state := app.NewMainWindowState(&fakeMainWindowStore{})

	options := state.Options(t.Context(), defaultMainWindowOptions())

	assert.Equal(t, defaultMainWindowOptions(), options)
}

func TestMainWindowOptionsKeepDefaultsWhenSavedStateIsBroken(t *testing.T) {
	state := app.NewMainWindowState(&fakeMainWindowStore{readErr: errors.New("invalid saved window state")})

	options := state.Options(t.Context(), defaultMainWindowOptions())

	assert.Equal(t, defaultMainWindowOptions(), options)
}

func TestMainWindowOptionsOpenWhereTheWindowWas(t *testing.T) {
	store := &fakeMainWindowStore{
		state: settings.WindowState{Bounds: settings.WindowBounds{X: -1800, Y: 60, Width: 1600, Height: 600}},
		ok:    true,
	}
	state := app.NewMainWindowState(store)

	options := state.Options(t.Context(), defaultMainWindowOptions())

	assert.Equal(t, application.WindowXY, options.InitialPosition)
	assert.Equal(t, -1800, options.X)
	assert.Equal(t, 60, options.Y)
	assert.Equal(t, 1600, options.Width)
	assert.Equal(t, 700, options.Height, "the height must not go below the minimum")
}

func TestMainWindowSaveWithoutWindowKeepsTheLoadedState(t *testing.T) {
	saved := settings.WindowState{Bounds: settings.WindowBounds{X: 10, Y: 20, Width: 1200, Height: 800}, Fullscreen: true}
	store := &fakeMainWindowStore{state: saved, ok: true}
	state := app.NewMainWindowState(store)
	state.Options(t.Context(), defaultMainWindowOptions())

	state.Save(t.Context())

	assert.Equal(t, []settings.WindowState{saved}, store.saved)
}

func TestMainWindowSaveWithoutAnyStateSavesNothing(t *testing.T) {
	store := &fakeMainWindowStore{}
	state := app.NewMainWindowState(store)

	state.Save(t.Context())

	assert.Empty(t, store.saved)
}

type fakeTrackedWindow struct {
	bounds     application.Rect
	fullscreen bool
	maximised  bool
	minimised  bool
	sizes      [][2]int
	positions  [][2]int
	handlers   map[events.WindowEventType]func(*application.WindowEvent)
}

func (w *fakeTrackedWindow) Bounds() application.Rect { return w.bounds }
func (w *fakeTrackedWindow) IsFullscreen() bool       { return w.fullscreen }
func (w *fakeTrackedWindow) IsMaximised() bool        { return w.maximised }
func (w *fakeTrackedWindow) IsMinimised() bool        { return w.minimised }

func (w *fakeTrackedWindow) SetSize(width, height int) application.Window {
	w.sizes = append(w.sizes, [2]int{width, height})
	w.bounds.Width, w.bounds.Height = width, height
	return nil
}

func (w *fakeTrackedWindow) SetPosition(x, y int) {
	w.positions = append(w.positions, [2]int{x, y})
	w.bounds.X, w.bounds.Y = x, y
}

func (w *fakeTrackedWindow) Fullscreen() application.Window {
	w.fullscreen = true
	return nil
}

func (w *fakeTrackedWindow) Maximise() application.Window {
	w.maximised = true
	return nil
}

func (w *fakeTrackedWindow) OnWindowEvent(event events.WindowEventType, handler func(*application.WindowEvent)) func() {
	w.handlers[event] = handler
	return nil
}

func TestMainWindowRestoresGeometryAndModeOnce(t *testing.T) {
	for _, test := range []struct {
		name       string
		fullscreen bool
		maximised  bool
	}{
		{"fullscreen", true, false},
		{"maximised", false, true},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &fakeMainWindowStore{
				state: settings.WindowState{
					Bounds:     settings.WindowBounds{X: 5000, Y: 200, Width: 1200, Height: 800},
					Fullscreen: test.fullscreen,
					Maximised:  test.maximised,
				},
				ok: true,
			}
			state := app.NewMainWindowState(store)
			state.Options(t.Context(), defaultMainWindowOptions())
			w := &fakeTrackedWindow{handlers: make(map[events.WindowEventType]func(*application.WindowEvent))}
			screen := &application.Screen{WorkArea: application.Rect{Width: 1600, Height: 1000}, IsPrimary: true}
			screenQueries := 0
			state.Track(w, func() []*application.Screen {
				screenQueries++
				return []*application.Screen{nil, screen}
			})

			w.handlers[events.Common.WindowRuntimeReady](nil)
			w.handlers[events.Common.WindowRuntimeReady](nil)
			assert.Equal(t, 1, screenQueries)
			assert.Equal(t, [][2]int{{1200, 800}}, w.sizes)
			assert.Equal(t, [][2]int{{200, 100}}, w.positions)
			assert.Equal(t, test.fullscreen, w.fullscreen)
			assert.Equal(t, test.maximised, w.maximised)
			state.Save(t.Context())
			assert.Equal(t, []settings.WindowState{{
				Bounds:     settings.WindowBounds{X: 200, Y: 100, Width: 1200, Height: 800},
				Fullscreen: test.fullscreen,
				Maximised:  test.maximised,
			}}, store.saved)
		})
	}
}

func TestMainWindowKeepsWindowedBoundsWhenModeChanges(t *testing.T) {
	store := &fakeMainWindowStore{saveErr: errors.New("save failed")}
	state := app.NewMainWindowState(store)
	w := &fakeTrackedWindow{handlers: make(map[events.WindowEventType]func(*application.WindowEvent))}
	state.Track(w, func() []*application.Screen { return nil })
	w.handlers[events.Common.WindowRuntimeReady](nil)
	w.handlers[events.Common.WindowDidMove](nil)
	assert.False(t, state.HasState())

	w.bounds = application.Rect{X: 25, Y: 50, Width: 1100, Height: 800}
	w.handlers[events.Common.WindowDidResize](nil)
	w.bounds = application.Rect{Width: 1600, Height: 1000}
	w.fullscreen = true
	w.maximised = true
	w.handlers[events.Common.WindowDidMove](nil)
	w.minimised = true
	w.fullscreen = false
	w.handlers[events.Common.WindowClosing](nil)
	state.Save(t.Context())

	assert.Equal(t, []settings.WindowState{{
		Bounds:     settings.WindowBounds{X: 25, Y: 50, Width: 1100, Height: 800},
		Fullscreen: true,
	}}, store.saved)
}
