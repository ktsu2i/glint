package app

import (
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

const (
	settingsWindowURL    = "/#settings"
	iconGalleryWindowURL = "/#icons"
)

// SingleWindow is a window Glint keeps at most one of, such as Settings:
// showing it again brings the open one to the front.
type SingleWindow struct {
	app     *application.App
	options application.WebviewWindowOptions
	mu      sync.Mutex
	window  *application.WebviewWindow
}

func NewSettingsWindow(desktop *application.App) *SingleWindow {
	return &SingleWindow{app: desktop, options: application.WebviewWindowOptions{
		Name:                "settings",
		Title:               "Settings",
		Width:               820,
		Height:              640,
		DisableResize:       true,
		MinimiseButtonState: application.ButtonDisabled,
		MaximiseButtonState: application.ButtonDisabled,
		URL:                 settingsWindowURL,
		BackgroundColour:    application.NewRGB(246, 246, 245),
		Mac: application.MacWindow{
			TitleBar: application.MacTitleBarHiddenInset,
		},
	}}
}

// NewIconGalleryWindow opens the gallery of app icons.
func NewIconGalleryWindow(desktop *application.App) *SingleWindow {
	return &SingleWindow{app: desktop, options: application.WebviewWindowOptions{
		Name:                "icons",
		Title:               "App Icons",
		Width:               1040,
		Height:              700,
		DisableResize:       true,
		MinimiseButtonState: application.ButtonDisabled,
		MaximiseButtonState: application.ButtonDisabled,
		URL:                 iconGalleryWindowURL,
		BackgroundColour:    application.NewRGB(246, 246, 245),
		Mac: application.MacWindow{
			TitleBar: application.MacTitleBarHiddenInset,
		},
	}}
}

func (w *SingleWindow) Show(_ *application.Context) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.window != nil {
		w.window.Show()
		w.window.Focus()
		return
	}
	window := w.app.Window.NewWithOptions(w.options)
	window.OnWindowEvent(events.Common.WindowClosing, w.onClose(window))
	w.window = window
}

func (w *SingleWindow) onClose(window *application.WebviewWindow) func(*application.WindowEvent) {
	return func(*application.WindowEvent) {
		w.mu.Lock()
		defer w.mu.Unlock()
		if w.window == window {
			w.window = nil
		}
	}
}

func ApplicationMenu(name string, openSettings, openIconGallery func(*application.Context)) *application.Menu {
	menu := application.NewMenu()
	appMenu := menu.AddSubmenu(name)
	appMenu.AddRole(application.About)
	appMenu.AddSeparator()
	appMenu.Add("Settings…").SetAccelerator("CmdOrCtrl+,").OnClick(openSettings)
	appMenu.Add("App Icons…").OnClick(openIconGallery)
	appMenu.AddSeparator()
	appMenu.AddRole(application.ServicesMenu)
	appMenu.AddSeparator()
	appMenu.AddRole(application.Hide)
	appMenu.AddRole(application.HideOthers)
	appMenu.AddRole(application.UnHide)
	appMenu.AddSeparator()
	appMenu.AddRole(application.Quit)
	menu.AddRole(application.FileMenu)
	menu.AddRole(application.EditMenu)
	menu.AddRole(application.ViewMenu)
	menu.AddRole(application.WindowMenu)
	return menu
}
