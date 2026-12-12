# Settings

The settings window: the display theme (Light, Dark, System), the accent color (Evergreen, Violet, Ember, Cobalt, Coral, Graphite), the interface language (English, Japanese), the default page layout of books (Single page, Spread), and whether the reader's toolbars show when a book opens (Show, Hide). All are app-wide and stored in `app_settings`.

## Sub-features

- theme: "Light", "Dark", or "System" under "Display theme"; stored as `appearance.theme`. The library and reader chrome follow it, and EPUB text is recolored; PDF pages keep their own colors
- accent: "Evergreen", "Violet", "Ember", "Cobalt", "Coral", or "Graphite" under "Accent color" in the "Appearance" tab; stored as `appearance.accent` (evergreen when unset). It sets `data-accent` on `<html>`, which swaps `--accent`, `--signal-deep`, and the ambient background colors for light and dark. Buttons keep `--solid-background`; only selections, reading progress, sliders, and saved bookmarks take the accent
- accent-app-icon: in a macOS build, saving an accent also repaints the Dock tile and gives the .app bundle a custom Finder icon (`Icon\r` plus a FinderInfo xattr); Evergreen removes it, and launch puts it back when an update replaced the bundle. The server-mode build has no AppKit, so check it with a `task build DEV=true` bundle launched with a temporary `HOME`
- system-theme: "System" follows the OS appearance (`prefers-color-scheme`) and switches live when it changes
- language: "English" or "Japanese" under "Interface language"; stored as `application.language`. All UI text and translated error messages follow it, and `<html lang>` changes
- page-layout: "Single page" or "Spread" under "Default page layout" in the "Reading" tab, one default for PDFs and EPUBs alike; stored as `reader.pageLayout` (single page when unset). A book opens in it unless it was switched in the reader (see [PDF reader](pdf-reader.md) and [EPUB reader](epub-reader.md)). Changing it clears `book_reading_states.page_layout` for every book, so they all follow it; picking the value already selected saves nothing
- reader-bars: "Show" or "Hide" under "Toolbars when a book opens" in the "Reading" tab; stored as `reader.showBarsOnOpen` (`true` / `false`, shown when unset). With "Hide", PDFs and EPUBs open with the top and bottom bars hidden; clicking the page or `Escape` still toggles them. The bars stay hidden until the setting loads, so they never flash in
- mcp-access: "Allow" or "Don't allow" under "AI agent access" in the "MCP" tab; stored as `mcp.enabled` (`true` / `false`, allowed when unset). With "Don't allow", every MCP tool answers with an error telling the model access is off. The MCP server reads the setting on each call, so no restart is needed
- mcp-setup: "Add to an AI agent" in the "MCP" tab shows the Claude Code command, Claude Desktop JSON, and Codex TOML built from the running binary's path, each with a "Copy the … setting" button that briefly reads "Copied" ("Could not copy" on failure)
- tabs: "Appearance", "Language", "Reading", and "MCP" in the "Settings sections" tab list
- persistence: all settings survive restarts and apply to every window

## How to get to it (user POV)

Glint menu → Settings… (⌘,) opens a separate settings window.

## Driving it with go tool verify

The native menu and the separate window are out of reach, but the window is the same app at `/#settings`, so open it in the page. The hash is read on load, so reload after `open`.

```bash
go tool verify open "/#settings"
go tool verify reload
go tool verify snapshot                  # heading "Appearance", tabs, "Display theme" buttons

# theme
go tool verify click button "Dark"
go tool verify sql "select value from app_settings where key = 'appearance.theme'"    # dark
go tool verify eval "({ theme: document.documentElement.dataset.theme, scheme: getComputedStyle(document.documentElement).colorScheme })"

# accent color
go tool verify click button "Ember"
go tool verify sql "select value from app_settings where key = 'appearance.accent'"   # ember
go tool verify eval "({ accent: document.documentElement.dataset.accent, color: getComputedStyle(document.documentElement).getPropertyValue('--accent') })"   # ember, #c2410c

# System follows the OS appearance, which the driver can emulate
go tool verify click button "/^System/"
go tool verify color-scheme dark
go tool verify eval "document.documentElement.dataset.theme"     # "dark"
go tool verify color-scheme light
go tool verify eval "document.documentElement.dataset.theme"     # "light"

# language
go tool verify click tab "Language"
go tool verify click button "/^Japanese/"
go tool verify sql "select value from app_settings where key = 'application.language'"   # ja
go tool verify snapshot                  # heading "言語", tabs "表示" and "言語"

# default page layout
go tool verify click tab "Reading"
go tool verify click button "/^Spread/"
go tool verify sql "select value from app_settings where key = 'reader.pageLayout'"   # spread
go tool verify sql "select page_layout from book_reading_states"    # '' for every book
# then open "/", reload, import a PDF, and check two .pdf-canvas with page_layout ''

# toolbars when a book opens
go tool verify click tab "Reading"
go tool verify click button "/^Hide/"
go tool verify sql "select value from app_settings where key = 'reader.showBarsOnOpen'"   # false
# then open "/", reload, open a book, and check the bars stay hidden
go tool verify eval "document.querySelector('.reader').className"     # no is-chrome-visible
go tool verify press Escape
go tool verify eval "document.querySelector('.reader').className"     # is-chrome-visible

# MCP access and setup
go tool verify click tab "MCP"
go tool verify wait "pre"
go tool verify click button "/^Don.t allow/"
go tool verify sql "select value from app_settings where key = 'mcp.enabled'"   # false
go tool verify click button "Copy the Codex setting"
go tool verify snapshot                  # the button reads "Copied"; code blocks show the verify binary's path
go tool verify mcp list_books            # error: "… turned off AI agent access …" until "Allow" is picked again (see mcp-server.md)

# the main window follows after a reload (it is a separate window in the app)
go tool verify open "/"
go tool verify reload
go tool verify snapshot                  # heading "本棚", button "本を追加"
go tool verify eval "({ lang: document.documentElement.lang, theme: document.documentElement.dataset.theme })"

# readers in the dark theme: keep screenshots of both
go tool verify screenshot /path/to/dark-pdf.png        # chrome dark, PDF page still white
go tool verify eval --in-book "getComputedStyle(document.body).color"   # light text in an EPUB

# persistence
go tool verify restart-app
go tool verify eval "({ lang: document.documentElement.lang, theme: document.documentElement.dataset.theme })"
```

To check translated errors, switch to Japanese and run the error paths in [library](library.md).

## Gotchas

- `open "/#settings"` from `/` is a same-document navigation and does not switch screens. Always `reload` after `open` when changing between `/` and `/#settings`.
- In the app the settings window tells the main window about changes through Wails events. The driver has one page, so it checks the main window after a reload instead. Live updates across two windows are a gap; check them in the real app.
- Once the UI is in Japanese, every label changes ("Add Book" → "本を追加", "Library" → "本棚"). Use the Japanese names, or switch back to English before running other feature files.
- Button names include their description ("English Use Glint in English"), so match them with `/^English/` or `/^Japanese/`. The driver's selector parser rejects `'` inside a name regex, so match "Don't allow" with `/^Don.t allow/`. In Japanese the theme buttons are "ライト", "ダーク", and "システム".
- The driver's emulated OS appearance starts as light. It only matters while the theme is "System".
- With no saved language, Glint uses English regardless of the OS or browser locale.
- The application menu and ⌘, are native and out of reach.
- Hovering a bar reveals it even when it is hidden, and the mouse stays where the last `click` left it. After clicking "Add Book" (top right), `hover` the page before taking a screenshot of hidden bars.
