package main

import (
	"context"
	"embed"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"

	mcpsdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/ktsu2i/glint/internal/app"
	"github.com/ktsu2i/glint/internal/assetserver"
	"github.com/ktsu2i/glint/internal/books"
	"github.com/ktsu2i/glint/internal/library"
	"github.com/ktsu2i/glint/internal/mcp"
	"github.com/ktsu2i/glint/internal/settings"
	"github.com/ktsu2i/glint/internal/update"
)

//go:embed all:frontend/dist
var assets embed.FS

var dataDirectoryName = "Glint"

// version is set at build time by scripts/build-macos.sh.
var version = "dev"

func main() {
	runMain(log.Fatal)
}

func runMain(fatal func(...any)) {
	var err error
	if len(os.Args) > 1 && os.Args[1] == "mcp" {
		err = serveMCP()
	} else {
		err = run()
	}
	if err != nil {
		fatal(err)
	}
}

// serveMCP answers MCP requests on stdin and stdout until the client disconnects.
// It reads the library without starting the app.
func serveMCP() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	return runMCP(ctx, &mcpsdk.StdioTransport{})
}

func runMCP(ctx context.Context, transport mcpsdk.Transport) error {
	dataDirectory, err := resolveDataDirectory()
	if err != nil {
		return err
	}
	path := filepath.Join(dataDirectory, "library.sqlite3")
	server := mcp.New(func(ctx context.Context) (*library.Store, error) {
		return library.OpenReadOnly(ctx, path)
	}, version)
	if err := server.Run(ctx, transport); err != nil && !errors.Is(err, context.Canceled) {
		return fmt.Errorf("serve MCP: %w", err)
	}
	return nil
}

var _ settings.SettingStore = (*library.Store)(nil)

func run() error {
	dataDirectory, err := resolveDataDirectory()
	if err != nil {
		return err
	}
	store := library.New(filepath.Join(dataDirectory, "library.sqlite3"))
	defer func() { _ = store.Close() }()
	if err := store.Connect(); err != nil {
		return err
	}

	assetSrv := assetserver.New()
	settingsManager := settings.NewManager(store)
	mainWindowState := app.NewMainWindowState(settingsManager)
	desktop := application.New(application.Options{
		Name: "Glint",
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(assets),
			Middleware: assetSrv.Middleware,
		},
		LogLevel: slog.LevelWarn,
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
		OnShutdown: saveAndClose(mainWindowState, store),
	})
	booksSvc := app.NewBooksService(books.New(store, dataDirectory), assetSrv, settingsManager, desktop)
	appIcon := app.NewAccentAppIcon()
	settingsWindow := app.NewSettingsWindow(desktop)
	iconGalleryWindow := app.NewIconGalleryWindow(desktop)
	settingsSvc := app.NewSettingsService(settingsManager, desktop.Event, appIcon, func() { iconGalleryWindow.Show(nil) })
	desktop.Menu.SetApplicationMenu(app.ApplicationMenu("Glint", settingsWindow.Show, iconGalleryWindow.Show))
	desktop.RegisterService(application.NewService(booksSvc))
	desktop.RegisterService(application.NewService(settingsSvc))
	desktop.RegisterService(application.NewService(app.NewSystemService(desktop, version, dataDirectory)))
	desktop.Event.OnApplicationEvent(events.Common.ApplicationStarted, startUpdater)
	desktop.Event.OnApplicationEvent(events.Common.ApplicationStarted, restoreAppIcon(settingsManager, appIcon))
	mainWindow := desktop.Window.NewWithOptions(mainWindowState.Options(context.Background(), application.WebviewWindowOptions{
		Title:            "Glint",
		Width:            1440,
		Height:           900,
		MinWidth:         1024,
		MinHeight:        700,
		URL:              "/",
		BackgroundColour: app.MainWindowBackground(context.Background(), settingsManager),
		Mac: application.MacWindow{
			TitleBar: application.MacTitleBarHiddenInsetUnified,
		},
	}))
	mainWindowState.Track(mainWindow, desktop.Screen.GetAll)
	app.CompactFullscreenTitleBar(mainWindow)
	desktop.RegisterService(application.NewService(app.NewWindowService(app.NewNativeWindowControls(mainWindow))))
	return desktop.Run()
}

func saveAndClose(mainWindowState *app.MainWindowState, store *library.Store) func() {
	return func() {
		mainWindowState.Save(context.Background())
		_ = store.Close()
	}
}

func startUpdater(*application.ApplicationEvent) {
	update.Start()
}

func restoreAppIcon(manager *settings.Manager, icon *app.AccentAppIcon) func(*application.ApplicationEvent) {
	return func(*application.ApplicationEvent) {
		app.RestoreAccentAppIcon(context.Background(), manager, icon)
	}
}

func resolveDataDirectory() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil {
		return "", fmt.Errorf("resolve user config directory: %w", err)
	}
	return filepath.Join(base, dataDirectoryName), nil
}
