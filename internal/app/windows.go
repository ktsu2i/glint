package app

import (
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

const settingsWindowURL = "/#settings"

type SettingsWindow struct {
	app    *application.App
	mu     sync.Mutex
	window *application.WebviewWindow
}

func NewSettingsWindow(desktop *application.App) *SettingsWindow {
	return &SettingsWindow{app: desktop}
}

func (w *SettingsWindow) Show(_ *application.Context) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.window != nil {
		w.window.Show()
		w.window.Focus()
		return
	}
	window := w.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:                "settings",
		Title:               "Settings",
		Width:               720,
		Height:              520,
		DisableResize:       true,
		MinimiseButtonState: application.ButtonDisabled,
		MaximiseButtonState: application.ButtonDisabled,
		URL:                 settingsWindowURL,
		BackgroundColour:    application.NewRGB(243, 245, 244),
		Mac: application.MacWindow{
			TitleBar: application.MacTitleBarHiddenInset,
		},
	})
	window.OnWindowEvent(events.Common.WindowClosing, w.onClose(window))
	w.window = window
}

func (w *SettingsWindow) onClose(window *application.WebviewWindow) func(*application.WindowEvent) {
	return func(*application.WindowEvent) {
		w.mu.Lock()
		defer w.mu.Unlock()
		if w.window == window {
			w.window = nil
		}
	}
}

func ApplicationMenu(name string, openSettings, openLicenses func(*application.Context)) *application.Menu {
	menu := application.NewMenu()
	appMenu := menu.AddSubmenu(name)
	appMenu.AddRole(application.About)
	appMenu.AddSeparator()
	appMenu.Add("Settings…").SetAccelerator("CmdOrCtrl+,").OnClick(openSettings)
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
	helpMenu := menu.AddSubmenu("Help")
	helpMenu.Add("View Dependency Licenses").OnClick(openLicenses)
	return menu
}
