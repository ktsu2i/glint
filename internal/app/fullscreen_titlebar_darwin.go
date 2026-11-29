//go:build darwin && cgo

package app

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework Cocoa
#import <Cocoa/Cocoa.h>

// glintSetToolbarVisible shows or hides the empty toolbar that the unified
// title bar style adds. Without it the title bar is only as tall as the
// traffic lights need.
static void glintSetToolbarVisible(void *nsWindow, bool visible) {
	if (nsWindow == NULL) {
		return;
	}
	dispatch_async(dispatch_get_main_queue(), ^{
		NSWindow *window = (__bridge NSWindow *)nsWindow;
		NSToolbar *toolbar = window.toolbar;
		if (toolbar != nil) {
			toolbar.visible = visible;
		}
	});
}
*/
import "C"

import (
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// CompactFullscreenTitleBar hides the unified style's toolbar in full screen,
// where it only makes the revealed title bar thicker.
func CompactFullscreenTitleBar(window *application.WebviewWindow) {
	setToolbarVisible := func(visible bool) func(*application.WindowEvent) {
		return func(*application.WindowEvent) {
			C.glintSetToolbarVisible(window.NativeWindow(), C.bool(visible))
		}
	}
	window.OnWindowEvent(events.Mac.WindowWillEnterFullScreen, setToolbarVisible(false))
	window.OnWindowEvent(events.Mac.WindowWillExitFullScreen, setToolbarVisible(true))
}
