//go:build darwin && cgo && !verify

package app

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework Cocoa
#import <Cocoa/Cocoa.h>
#include <stdlib.h>

static void *glintCreateAlert(const char *title, const char *message, bool critical) {
	NSAlert *alert = [[NSAlert alloc] init];
	// The critical style shows the caution sign badged with the app icon.
	alert.alertStyle = critical ? NSAlertStyleCritical : NSAlertStyleInformational;
	alert.messageText = [NSString stringWithUTF8String:title];
	alert.informativeText = [NSString stringWithUTF8String:message];
	return (__bridge_retained void *)alert;
}

static void glintAddAlertButton(void *ref, const char *label, bool isDefault, bool isCancel, bool destructive) {
	NSAlert *alert = (__bridge NSAlert *)ref;
	NSButton *button = [alert addButtonWithTitle:[NSString stringWithUTF8String:label]];
	if (isDefault) {
		button.keyEquivalent = @"\r";
	} else if (isCancel) {
		button.keyEquivalent = @"\033";
	} else {
		button.keyEquivalent = @"";
	}
	button.hasDestructiveAction = destructive;
}

// glintRunAlert shows the alert modally, releases it, and returns the index
// of the clicked button in the order the buttons were added.
static int glintRunAlert(void *ref) {
	NSAlert *alert = (__bridge_transfer NSAlert *)ref;
	NSModalResponse response = [alert runModal];
	return (int)(response - NSAlertFirstButtonReturn);
}
*/
import "C"

import (
	"slices"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// showMessageDialog shows dialog as an NSAlert. Wails cannot mark a button
// as destructive, which macOS draws in red.
func showMessageDialog(dialog *application.MessageDialog, destructive *application.Button) {
	application.InvokeAsync(func() {
		title := C.CString(dialog.Title)
		defer C.free(unsafe.Pointer(title))
		message := C.CString(dialog.Message)
		defer C.free(unsafe.Pointer(message))
		critical := dialog.DialogType == application.WarningDialogType ||
			dialog.DialogType == application.ErrorDialogType
		alert := C.glintCreateAlert(title, message, C.bool(critical))

		// Like Wails, add the buttons in reverse so that the first one added
		// to the dialog ends up on the left.
		buttons := slices.Clone(dialog.Buttons)
		slices.Reverse(buttons)
		for _, button := range buttons {
			label := C.CString(button.Label)
			C.glintAddAlertButton(alert, label, C.bool(button.IsDefault), C.bool(button.IsCancel),
				C.bool(button == destructive))
			C.free(unsafe.Pointer(label))
		}

		clicked := int(C.glintRunAlert(alert))
		if clicked >= 0 && clicked < len(buttons) && buttons[clicked].Callback != nil {
			buttons[clicked].Callback()
		}
	})
}
