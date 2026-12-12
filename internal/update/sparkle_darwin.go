//go:build darwin && sparkle

package update

/*
#cgo CFLAGS: -x objective-c -fobjc-arc
#cgo LDFLAGS: -framework Cocoa -framework Sparkle
#import <Cocoa/Cocoa.h>
#import <Sparkle/Sparkle.h>

static SPUStandardUpdaterController *glintUpdaterController = nil;

static void glintInstallCheckForUpdatesMenuItem(void) {
	NSMenu *mainMenu = [NSApp mainMenu];
	if (mainMenu == nil || [mainMenu numberOfItems] == 0) {
		return;
	}
	NSMenu *appMenu = [[mainMenu itemAtIndex:0] submenu];
	if (appMenu == nil) {
		return;
	}
	SEL action = @selector(checkForUpdates:);
	for (NSMenuItem *item in [appMenu itemArray]) {
		if ([item action] == action) {
			return;
		}
	}
	NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:@"Check for Updates…"
		action:action
		keyEquivalent:@""];
	[item setTarget:glintUpdaterController];
	NSInteger index = [appMenu numberOfItems] > 0 ? 1 : 0;
	[appMenu insertItem:item atIndex:index];
}

static void glintStartUpdater(void) {
	dispatch_async(dispatch_get_main_queue(), ^{
		if (glintUpdaterController != nil) {
			return;
		}
		glintUpdaterController = [[SPUStandardUpdaterController alloc]
			initWithStartingUpdater:YES
			updaterDelegate:nil
			userDriverDelegate:nil];
		glintInstallCheckForUpdatesMenuItem();
		// Scheduled checks skip the first launch and wait a day, so also check on every launch.
		SPUUpdater *updater = [glintUpdaterController updater];
		if ([updater automaticallyChecksForUpdates] && [updater canCheckForUpdates]) {
			[updater checkForUpdatesInBackground];
		}
	});
}

// glintOnMain runs work on the main thread and waits for it, as Sparkle expects.
static void glintOnMain(dispatch_block_t work) {
	if ([NSThread isMainThread]) {
		work();
	} else {
		dispatch_sync(dispatch_get_main_queue(), work);
	}
}

static int glintAutomaticallyChecksForUpdates(void) {
	__block BOOL result = NO;
	glintOnMain(^{
		if (glintUpdaterController != nil) {
			result = [[glintUpdaterController updater] automaticallyChecksForUpdates];
		}
	});
	return result ? 1 : 0;
}

static void glintSetAutomaticallyChecksForUpdates(int enabled) {
	glintOnMain(^{
		if (glintUpdaterController != nil) {
			[[glintUpdaterController updater] setAutomaticallyChecksForUpdates:enabled != 0];
		}
	});
}

static void glintCheckForUpdates(void) {
	dispatch_async(dispatch_get_main_queue(), ^{
		if (glintUpdaterController != nil) {
			[glintUpdaterController checkForUpdates:nil];
		}
	});
}
*/
import "C"

const Enabled = true

func Start() {
	C.glintStartUpdater()
}

// AutomaticallyChecks reports whether Sparkle checks for updates on its own.
func AutomaticallyChecks() bool {
	return C.glintAutomaticallyChecksForUpdates() != 0
}

// SetAutomaticallyChecks turns Sparkle's scheduled checks on or off. Sparkle keeps the choice.
func SetAutomaticallyChecks(enabled bool) {
	value := C.int(0)
	if enabled {
		value = 1
	}
	C.glintSetAutomaticallyChecksForUpdates(value)
}

// CheckNow asks Sparkle to check for updates and show the result.
func CheckNow() {
	C.glintCheckForUpdates()
}
