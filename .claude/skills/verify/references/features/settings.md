# Settings

The settings window: a sidebar with five tabs, General, Appearance, Reading, Shortcuts, and AI, each a list of grouped rows. The app stays on near-neutral grays colored by one theme (`--accent`, evergreen by default), which faintly tints the main window background and marks switches that are on, selections, and reading progress. All settings are app-wide and stored in `app_settings`, except the update choice, which Sparkle keeps.

## Sub-features

- tabs: "General", "Appearance", "Reading", "Shortcuts", and "AI" in the "Settings sections" navigation (a vertical tab list). The window opens on General, and the `h1` names the current tab
- language: the "Interface language" select under "Language" in General ("English" or "日本語"); stored as `application.language`. All UI text and translated error messages follow it, and `<html lang>` changes
- library-sort: the "Sort books by" select under "Library" in General ("Recently Opened", "Date Added", "Title", "Reading Progress"); stored as `library.sortOrder`, the same setting as the sort menu in the library. Saving it emits `settings:library-changed`, and the library follows
- library-data: "Library data" in General shows the data folder shortened with `~`, and "Show in Finder" opens it (`SystemService.ShowDataDirectory`, through Wails `Browser.OpenFile`)
- updates: under "Updates" in General. With Sparkle (`darwin && sparkle` builds), a "Check for updates automatically" switch (Sparkle's `automaticallyChecksForUpdates`) and "Check Now" (Sparkle's own window). Other builds show only "Glint <version>" and "This build doesn't update itself."
- theme: "Light", "Dark", or "System" under "Mode" in Appearance; stored as `appearance.theme`. The library and reader chrome follow it, and EPUB text is recolored; PDF pages keep their own colors
- system-theme: "System" follows the OS appearance (`prefers-color-scheme`) and switches live when it changes
- color-theme: six unlabeled swatch buttons, named "Evergreen", "Violet", "Ember", "Cobalt", "Coral", and "Graphite" for assistive tech, in the "Theme" group in Appearance; stored as `appearance.accent` (evergreen when unset). It sets `<html data-accent>` in every window, which changes `--accent` and the faint background tint (`--ambient-*`). Saving emits `settings:accent-changed`, and the main window follows without a reload. The main window opens on the theme's light background (`MainWindowBackground`)
- app-icon: twelve icon buttons in the "Icon" group in Appearance, in two rows: the dark tiles with the same names as the themes, then the white tiles named "Evergreen on white" and so on (「エバーグリーン（白）」 in Japanese), stored with a `-light` suffix (`coral-light`); stored as `appearance.icon`. Until an icon is saved it is the theme's (installs from before kept the icon in `appearance.accent`), and the first theme change saves that icon, so changing the theme never changes the icon. The icon never changes the colors of the app
- icon-gallery: "Browse Gallery…" under the twelve tiles in Appearance (and Glint menu → App Icons…) opens the "App Icons" window (1200 × 720) at `/#icons`, a single window like Settings. It lists 54 icons in nine groups (Basic, Neon, Glass, Clay, Metal, Gems, Materials, Light, Specials), six to a row so the six colors of a finish (Gradient, Neon, Glass, Clay) line up; Basic holds the dark tiles, the white tiles, and the gradients, with "All" and the groups in the "Icon groups" navigation and a "Search icons" searchbox that filters by name. The icons show no labels: each button carries the icon's name as its accessible name, with no tooltip. The one in use has `aria-current="true"` and an accent ring. Clicking an icon shows it in the "Selected icon" panel: a large preview, its name (the color alone for a dark tile or a Neon, Glass, or Clay finish, whose group already names it; the full name for a white tile or a gradient), group, and a sentence about it, a "Color" group of six swatches for the icons that come in every color, and "Use This Icon", which saves it as `appearance.icon` (gallery names such as `gold-foil`) and turns into a disabled "In Use". Saving emits `settings:icon-changed`, and the settings window then shows "In use: <name>" next to the button when the icon is not one of the twelve tiles. The gallery artwork is SVG (`frontend/src/features/settings/appicons/gallery`); the Dock and Finder get HEIC renders of it (`internal/app/appicons`, `scripts/generate-app-icons.mjs`)
- app-icon-surface: in a macOS build, saving an icon repaints the Dock tile and gives the .app bundle a custom Finder icon (`Icon\r` plus a FinderInfo xattr); Evergreen removes it, and launch puts it back when an update replaced the bundle. The server-mode build has no AppKit, so check it with a `task build DEV=true` bundle launched with a temporary `HOME`
- page-layout: the "Page layout" segmented control ("Single page" / "Spread") under "Opening a book" in Reading, one default for PDFs and EPUBs alike; stored as `reader.pageLayout` (single page when unset). A book opens in it unless it was switched in the reader (see [PDF reader](pdf-reader.md) and [EPUB reader](epub-reader.md)). Changing it clears `book_reading_states.page_layout` for every book; picking the value already selected saves nothing
- reader-bars: the "Show toolbars" switch under "Opening a book"; stored as `reader.showBarsOnOpen` (shown when unset). Off opens PDFs and EPUBs with the top and bottom bars hidden; clicking the page or `Escape` still toggles them
- epub-text: under "EPUB text" in Reading, the "Font" select, "Text size" stepper ("Smaller text" / "Larger text", 80–200% in steps of 10), and "Line spacing" and "Margins" segmented controls; stored as `reader.epubFont`, `reader.epubFontScale`, `reader.epubLineHeight`, `reader.epubMargin`, the same settings as the EPUB reader's view menu. Saving emits `settings:reader-changed`, and an open EPUB reloads them
- read-aloud: under "Read aloud" in Reading, the "Japanese" select (Glint's voices "Mio (Glint)" and "Yamato (Glint)", then the system's Japanese voices; Mio is shown when nothing is saved), the "Other languages" select ("Match the book's language" plus the system voices that are not Japanese), and the "Speed" segmented control (0.8×, 1×, 1.25×, 1.5×); stored as `readAloud.japaneseVoice` (`glint:chibi:mio` / `glint:chibi:yamato` or a `voiceURI`, empty for Mio), `readAloud.voice` (a `voiceURI`, empty for automatic) and `readAloud.rate`. Text with kana or kanji is read with the Japanese voice, everything else with the other voice, whatever the interface language. Glint's voices are chibi-tts running in a Web Worker on the model files under `/chibi/` (never fetched from the network) and played through Web Audio; a saved system voice this Mac no longer has falls back to Mio for Japanese. Saving emits `settings:read-aloud-changed`, and the readers pick it up
- shortcuts: the Shortcuts tab lists every action under "Library" and "Reader", each row a group named after the action with one key. "Change the key for <action>" (the button showing the key) records the next key press and replaces the key (it reads "Press keys…"; Escape or a second click stops), "Remove the key for <action>" leaves the action with "None", "Use the default key for <action>" appears once an action was changed, and "Restore All Defaults" resets every action. Zoom in's ⌘+ also answers to ⌘= and ⌘; (shown only as ⌘+). A key another action in the same screen answers to, or a reserved key (Escape, ⌘, and the app menu's ⌘Q, ⌘W, ⌘C, and the like), is refused with an alert. Stored as `shortcuts`, JSON of only the changed actions, each a key or "" for none. Saving emits `settings:shortcuts-changed`; the library and readers follow, and their key hints (`kbd`, `aria-keyshortcuts`) show the key or disappear. Keys without ⌘ or ⌥ never fire inside a text field
- shortcut hints: the "Display" section at the top of the Shortcuts tab has the switch "Show shortcuts on buttons" (on by default). Off hides every key hint `kbd` outside the settings (library buttons and tooltips, the tooltips of the reader's top bar and page-turn buttons (`.tool-button-tooltip kbd`), the PDF View menu's fit buttons, the note's finish hint) but keeps `aria-keyshortcuts`. Stored as `shortcuts.showHints` (`true`/`false`); saving emits `settings:shortcut-hints-changed`
- mcp-setup: the "MCP" section in the AI tab shows the Claude Code command, Claude Desktop JSON, and Codex TOML built from the running binary's path, each with a "Copy the … setting" button that briefly reads "Copied" ("Could not copy" on failure)
- persistence: all settings survive restarts and apply to every window

## How to get to it (user POV)

Glint menu → Settings… (⌘,) opens a separate settings window. The icon gallery opens from Glint menu → App Icons… or "Browse Gallery…" in Appearance.

## Driving it with go tool verify

The native menu and the separate window are out of reach, but the window is the same app at `/#settings`, so open it in the page. The hash is read on load, so reload after `open`.

```bash
go tool verify open "/#settings"
go tool verify reload
go tool verify snapshot                  # heading "General", tabs, "Interface language" combobox

# General
go tool verify sql "select value from app_settings where key = 'library.sortOrder'"
go tool verify click button "Show in Finder"         # no alert; opens the temp data folder in Finder
go tool verify snapshot                  # "Glint dev" and "This build doesn't update itself." in a verify build
# language and sort order are native <select>s, which the driver has no command to pick from;
# unit tests and e2e cover them

# Appearance
go tool verify click tab "Appearance"
go tool verify click button "Dark"
go tool verify sql "select value from app_settings where key = 'appearance.theme'"    # dark
go tool verify click-css "[aria-label='Theme'] [aria-label='Ember']"                  # every name is also an icon button
go tool verify sql "select value from app_settings where key = 'appearance.accent'"   # ember
go tool verify eval "({ accent: document.documentElement.dataset.accent ?? null, color: getComputedStyle(document.documentElement).getPropertyValue('--accent') })"   # ember, #fdba74 (dark)
go tool verify sql "select value from app_settings where key = 'appearance.icon'"     # evergreen, the icon before the theme changed
go tool verify click-css "[aria-label='Icon'] [aria-label='Coral']"
go tool verify sql "select value from app_settings where key = 'appearance.icon'"     # coral; appearance.accent stays ember

# Icon gallery, the window behind "Browse Gallery…"
go tool verify open "/#icons"
go tool verify reload
go tool verify wait "text=54 icons"
go tool verify click-css ".icon-gallery-grid [aria-label='Gold foil']"   # shows it in the panel; nothing is saved yet
go tool verify click button "Use This Icon"
go tool verify sql "select value from app_settings where key = 'appearance.icon'"     # gold-foil

# System follows the OS appearance, which the driver can emulate
go tool verify click button "System"
go tool verify color-scheme dark
go tool verify eval "document.documentElement.dataset.theme"     # "dark"

# Reading
go tool verify click tab "Reading"
go tool verify click button "Spread"
go tool verify sql "select value from app_settings where key = 'reader.pageLayout'"   # spread
go tool verify click switch "Show toolbars"
go tool verify sql "select value from app_settings where key = 'reader.showBarsOnOpen'"   # false
go tool verify click button "Larger text"
go tool verify click button "1.25×"
go tool verify sql "select key, value from app_settings where key like 'readAloud.%' or key like 'reader.epub%'"

# Shortcuts
go tool verify click tab "Shortcuts"
go tool verify click button "Change the key for Next page"
go tool verify press j
go tool verify sql "select value from app_settings where key = 'shortcuts'"   # {"reader.nextPage":"J"}
go tool verify click switch "Show shortcuts on buttons"
go tool verify sql "select value from app_settings where key = 'shortcuts.showHints'"   # false

# AI
go tool verify click tab "AI"
go tool verify wait "pre"
go tool verify click button "Copy the Codex setting"

# the main window follows after a reload (it is a separate window in the app)
go tool verify open "/"
go tool verify reload
go tool verify eval "({ lang: document.documentElement.lang, theme: document.documentElement.dataset.theme, accent: document.documentElement.dataset.accent, base: getComputedStyle(document.documentElement).getPropertyValue('--ambient-base') })"
# base: #edeae6 in light, #121110 in dark for ember (evergreen: #e7ebe9, #0e1311)

# persistence
go tool verify restart-app
go tool verify eval "({ lang: document.documentElement.lang, theme: document.documentElement.dataset.theme })"
```

To check translated errors, switch to Japanese and run the error paths in [library](library.md).

## Gotchas

- `open "/#settings"` from `/` is a same-document navigation and does not switch screens. Always `reload` after `open` when changing between `/` and `/#settings`.
- The page remembers the last tab only until a reload; after `reload` the window is back on General. Click the tab before acting on its rows.
- In the app the settings window tells the main window about changes through Wails events. The driver has one page, so it checks the main window after a reload instead. Live updates across two windows are a gap; check them in the real app.
- Switches have the `switch` role (`click switch "…"`, state in `aria-checked`); segmented choices and mode and app icon buttons are `button`s with `aria-pressed`.
- "Wide" and "Narrow" appear in both "Line spacing" and "Margins"; `click button "Wide"` hits the first (line spacing).
- The voice lists come from `speechSynthesis.getVoices()`, which may be empty in the driver's WebKit (or arrive after the first render); then "Japanese" lists only Glint's voices and "Other languages" only "Match the book's language". WebKit may list the same system voice twice.
- Updates (the switch and "Check Now") exist only in Sparkle builds, which the driver cannot run.
- Once the UI is in Japanese, every label changes (tabs "一般", "表示", "読書", "AI"). Use the Japanese names, or switch back to English before running other feature files.
- The driver's emulated OS appearance starts as light. It only matters while the theme is "System".
- The application menu and ⌘, are native and out of reach.
- The gallery is the same app at `/#icons`: `open "/#icons"`, then `reload`. "Browse Gallery…" opens a native window, which the driver cannot see; clicking it only shows that no alert appears.
