//go:build darwin && cgo

package app

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework Cocoa
#include <stdlib.h>
#import <Cocoa/Cocoa.h>

// glintSetDockIcon replaces the Dock tile of the running app. NULL restores
// the icon of the app bundle.
static void glintSetDockIcon(const void *bytes, int length) {
	NSData *data = length > 0 ? [NSData dataWithBytes:bytes length:length] : nil;
	dispatch_async(dispatch_get_main_queue(), ^{
		NSImage *image = data != nil ? [[NSImage alloc] initWithData:data] : nil;
		[NSApp setApplicationIconImage:image];
	});
}

// glintSetBundleIcon gives the app bundle a custom Finder icon, as Get Info
// does. NULL removes the custom icon.
static bool glintSetBundleIcon(const char *path, const void *bytes, int length) {
	@autoreleasepool {
		NSImage *image = nil;
		if (length > 0) {
			image = [[NSImage alloc] initWithData:[NSData dataWithBytes:bytes length:length]];
			if (image == nil) {
				return false;
			}
		}
		NSString *bundle = [NSString stringWithUTF8String:path];
		return [[NSWorkspace sharedWorkspace] setIcon:image forFile:bundle options:0];
	}
}
*/
import "C"

import (
	"fmt"
	"os"
	"unsafe"
)

type nativeIconSurface struct{}

func (nativeIconSurface) SetDockIcon(png []byte) {
	if len(png) == 0 {
		C.glintSetDockIcon(nil, 0)
		return
	}
	C.glintSetDockIcon(unsafe.Pointer(&png[0]), C.int(len(png)))
}

func (nativeIconSurface) SetBundleIcon(bundlePath string, png []byte) error {
	path := C.CString(bundlePath)
	defer C.free(unsafe.Pointer(path))
	var bytes unsafe.Pointer
	if len(png) > 0 {
		bytes = unsafe.Pointer(&png[0])
	}
	if !C.glintSetBundleIcon(path, bytes, C.int(len(png))) {
		return fmt.Errorf("set the icon of %s", bundlePath)
	}
	return nil
}

// NewAccentAppIcon changes the Dock tile and the bundle icon through AppKit.
func NewAccentAppIcon() *AccentAppIcon {
	executable, err := os.Executable()
	if err != nil {
		executable = ""
	}
	return newAccentAppIcon(nativeIconSurface{}, executable)
}
