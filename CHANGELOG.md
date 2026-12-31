# Changelog

## [v0.13.1](https://github.com/ktsu2i/glint/compare/v0.13.0...v0.13.1) - 2026-12-31

### Other Changes
- refactor: remove comments that restate the code by @ktsu2i in https://github.com/ktsu2i/glint/pull/230
- chore: replace jactionlint with arbitre and drop ghalint by @ktsu2i in https://github.com/ktsu2i/glint/pull/232
- chore: move the Taskfile tasks to mise by @ktsu2i in https://github.com/ktsu2i/glint/pull/233
- chore(deps): Bump vite-plus from 1.9.0 to 1.12.0 in /frontend by @dependabot[bot] in https://github.com/ktsu2i/glint/pull/234

## [v0.13.0](https://github.com/ktsu2i/glint/compare/v0.12.0...v0.13.0) - 2026-12-20

### New Features
- feat: read Japanese aloud with built-in chibi-tts voices by @ktsu2i in https://github.com/ktsu2i/glint/pull/228
- feat: choose the voice that reads Japanese aloud by @ktsu2i in https://github.com/ktsu2i/glint/pull/229
### Other Changes
- test: run the e2e suite as Gherkin scenarios with playwright-bdd by @ktsu2i in https://github.com/ktsu2i/glint/pull/224
- chore: drop the spread note from the EPUB view menu by @ktsu2i in https://github.com/ktsu2i/glint/pull/226
- chore(frontend): bump Node.js to 26.15.1 by @ktsu2i in https://github.com/ktsu2i/glint/pull/227

## [v0.12.0](https://github.com/ktsu2i/glint/compare/v0.11.2...v0.12.0) - 2026-12-14

### New Features
- feat: add fit width and keyboard zoom to the PDF reader by @ktsu2i in https://github.com/ktsu2i/glint/pull/217
- feat: let users choose keyboard shortcuts by @ktsu2i in https://github.com/ktsu2i/glint/pull/218
- feat: let users hide the shortcut keys shown on buttons by @ktsu2i in https://github.com/ktsu2i/glint/pull/219
- feat: open the reader's panels and top bar buttons with shortcuts by @ktsu2i in https://github.com/ktsu2i/glint/pull/222
### Other Changes
- fix: decode library covers during paint so they do not stay blank by @ktsu2i in https://github.com/ktsu2i/glint/pull/214
- feat: shorten the names of the left and right page shortcuts by @ktsu2i in https://github.com/ktsu2i/glint/pull/220
- fix: show tooltips above the reader's side sheet by @ktsu2i in https://github.com/ktsu2i/glint/pull/223

## [v0.11.2](https://github.com/ktsu2i/glint/compare/v0.11.1...v0.11.2) - 2026-12-12

### Other Changes
- refactor: replace effects with useEffectEvent, callback refs, and listener hooks by @ktsu2i in https://github.com/ktsu2i/glint/pull/198
- refactor: share saved settings through external stores by @ktsu2i in https://github.com/ktsu2i/glint/pull/199
- refactor: load settings data for use() instead of in effects by @ktsu2i in https://github.com/ktsu2i/glint/pull/201
- chore: allow effects only in listed files by @ktsu2i in https://github.com/ktsu2i/glint/pull/202
- refactor: move library loads, search debounce, and rename focus off effects by @ktsu2i in https://github.com/ktsu2i/glint/pull/203
- feat: write notes on the sticky note and save them however it closes by @ktsu2i in https://github.com/ktsu2i/glint/pull/205
- docs: lead the README with reading alongside AI and shorten it by @ktsu2i in https://github.com/ktsu2i/glint/pull/206
- docs: drop the README sub line by @ktsu2i in https://github.com/ktsu2i/glint/pull/207
- docs: update the README demo GIF by @ktsu2i in https://github.com/ktsu2i/glint/pull/208
- docs: update the README demo GIF by @ktsu2i in https://github.com/ktsu2i/glint/pull/209
- refactor: keep each Go test next to the file it covers by @ktsu2i in https://github.com/ktsu2i/glint/pull/210
- feat: split metal, gems, materials, and light out of the icon specials by @ktsu2i in https://github.com/ktsu2i/glint/pull/211
- feat: add rose gold foil, chrome, and titanium app icons by @ktsu2i in https://github.com/ktsu2i/glint/pull/212
- feat: show the gradient icons under Basic in the icon gallery by @ktsu2i in https://github.com/ktsu2i/glint/pull/213

## [v0.11.1](https://github.com/ktsu2i/glint/compare/v0.11.0...v0.11.1) - 2026-12-12

### Other Changes
- feat: draw the basic app icons as SVG by @ktsu2i in https://github.com/ktsu2i/glint/pull/195
- docs: update the demo gif by @ktsu2i in https://github.com/ktsu2i/glint/pull/197

## [v0.11.0](https://github.com/ktsu2i/glint/compare/v0.10.0...v0.11.0) - 2026-12-12

### New Features
- feat: group books into collections on the shelf by @ktsu2i in https://github.com/ktsu2i/glint/pull/179
- feat: move status and format filters to a menu next to sort by @ktsu2i in https://github.com/ktsu2i/glint/pull/180
- feat: add a Cmd+N shortcut for a new collection by @ktsu2i in https://github.com/ktsu2i/glint/pull/182
- feat: let readers pick an accent color in settings by @ktsu2i in https://github.com/ktsu2i/glint/pull/187
- feat: repaint the app icon in the chosen accent color by @ktsu2i in https://github.com/ktsu2i/glint/pull/189
- feat: redesign the settings window around a sidebar by @ktsu2i in https://github.com/ktsu2i/glint/pull/190
- feat: pick a color theme and an app icon separately by @ktsu2i in https://github.com/ktsu2i/glint/pull/191
- feat: add white app icons in a second row by @ktsu2i in https://github.com/ktsu2i/glint/pull/193
- feat: add a gallery of app icons by @ktsu2i in https://github.com/ktsu2i/glint/pull/194
### Other Changes
- feat: add several books at once by @ktsu2i in https://github.com/ktsu2i/glint/pull/176
- docs: update the README demo GIF by @ktsu2i in https://github.com/ktsu2i/glint/pull/178
- feat: let MCP clients list collections and filter books by @ktsu2i in https://github.com/ktsu2i/glint/pull/181
- feat: shorten the empty collections hint by @ktsu2i in https://github.com/ktsu2i/glint/pull/183
- perf: speed up library and in-book search by @ktsu2i in https://github.com/ktsu2i/glint/pull/185
- test: cover boundaries and branches found by mutation testing by @ktsu2i in https://github.com/ktsu2i/glint/pull/186
- feat: replace the app icon with the bookmark mark by @ktsu2i in https://github.com/ktsu2i/glint/pull/188
- feat: rename the integrations tab to AI and drop the MCP access switch by @ktsu2i in https://github.com/ktsu2i/glint/pull/192

## [v0.10.0](https://github.com/ktsu2i/glint/compare/v0.9.0...v0.10.0) - 2026-12-11

### New Features
- feat: add a library sidebar with filters, search, and the last book by @ktsu2i in https://github.com/ktsu2i/glint/pull/168
### Other Changes
- chore: require external test packages with testpackage by @ktsu2i in https://github.com/ktsu2i/glint/pull/164
- fix: bump Go to 1.27.5 and golang.org/x/net to v0.64.0 by @ktsu2i in https://github.com/ktsu2i/glint/pull/166
- feat: list highlight notes across the library over MCP by @ktsu2i in https://github.com/ktsu2i/glint/pull/167
- feat: show the ⌘O shortcut on the Add Book button by @ktsu2i in https://github.com/ktsu2i/glint/pull/169
- feat: hide and show the library sidebar by @ktsu2i in https://github.com/ktsu2i/glint/pull/170
- feat: show the Command-B shortcut in a tooltip on the sidebar toggle by @ktsu2i in https://github.com/ktsu2i/glint/pull/172
- test: run the waitForHost poll test in a synctest bubble by @ktsu2i in https://github.com/ktsu2i/glint/pull/173
- test: run the link preview and search tests on fake timers by @ktsu2i in https://github.com/ktsu2i/glint/pull/175
- refactor: pass the readiness probe to waitForApp by @ktsu2i in https://github.com/ktsu2i/glint/pull/174

## [v0.9.0](https://github.com/ktsu2i/glint/compare/v0.8.1...v0.9.0) - 2026-12-09

### New Features
- feat: let EPUB readers choose the font, line spacing, and margins by @ktsu2i in https://github.com/ktsu2i/glint/pull/153
- feat: add notes to highlights by @ktsu2i in https://github.com/ktsu2i/glint/pull/159
- feat: go back and forward after a jump in the reader by @ktsu2i in https://github.com/ktsu2i/glint/pull/162
- feat: preview links to notes and other pages without leaving the page by @ktsu2i in https://github.com/ktsu2i/glint/pull/163
### Other Changes
- docs: drop repo connection and book-to-repo mapping from AGENTS.md by @ktsu2i in https://github.com/ktsu2i/glint/pull/150
- refactor: route book service reads through the reader by @ktsu2i in https://github.com/ktsu2i/glint/pull/151
- fix: serve the dev frontend on 127.0.0.1 so Wails can reach it by @ktsu2i in https://github.com/ktsu2i/glint/pull/154
- chore: check coverage in a pre-push hook by @ktsu2i in https://github.com/ktsu2i/glint/pull/155
- chore: type-check e2e and config files with node types in per-file lint by @ktsu2i in https://github.com/ktsu2i/glint/pull/157
- docs: describe Glint as a minimal ebook reader in the README by @ktsu2i in https://github.com/ktsu2i/glint/pull/158
- chore: make the Go coverage script executable by @ktsu2i in https://github.com/ktsu2i/glint/pull/160
- fix: keep PDF highlights within the text when the UI is in Japanese by @ktsu2i in https://github.com/ktsu2i/glint/pull/161

## [v0.8.1](https://github.com/ktsu2i/glint/compare/v0.8.0...v0.8.1) - 2026-12-06

### Other Changes
- docs: drop client-specific MCP setup from the README by @ktsu2i in https://github.com/ktsu2i/glint/pull/126
- fix: shorten the MCP settings copy and say AI agents by @ktsu2i in https://github.com/ktsu2i/glint/pull/127
- refactor: assert interface implementations at compile time by @ktsu2i in https://github.com/ktsu2i/glint/pull/129
- chore: add hk git hooks by @ktsu2i in https://github.com/ktsu2i/glint/pull/130
- chore: replace aqua with mise by @ktsu2i in https://github.com/ktsu2i/glint/pull/131
- chore: migrate frontend toolchain to Vite+ by @ktsu2i in https://github.com/ktsu2i/glint/pull/133
- fix(verify): find the database on Linux by @ktsu2i in https://github.com/ktsu2i/glint/pull/134
- chore: add MIT license by @ktsu2i in https://github.com/ktsu2i/glint/pull/135
- chore: remove frontend-design skill by @ktsu2i in https://github.com/ktsu2i/glint/pull/136
- feat: bundle third-party licenses with the app by @ktsu2i in https://github.com/ktsu2i/glint/pull/137
- docs: add contributing guide by @ktsu2i in https://github.com/ktsu2i/glint/pull/139
- chore(deps): bump github.com/google/cel-go from 0.28.0 to 0.29.0 by @dependabot[bot] in https://github.com/ktsu2i/glint/pull/138
- docs: add security policy by @ktsu2i in https://github.com/ktsu2i/glint/pull/140
- chore: add issue and pull request templates by @ktsu2i in https://github.com/ktsu2i/glint/pull/141
- chore: add create-pr skill by @ktsu2i in https://github.com/ktsu2i/glint/pull/142
- chore: bump pnpm to 12.26.0 by @ktsu2i in https://github.com/ktsu2i/glint/pull/143
- chore: add commit skill by @ktsu2i in https://github.com/ktsu2i/glint/pull/144
- feat: call MCP tools on the verify instance with go tool verify mcp by @ktsu2i in https://github.com/ktsu2i/glint/pull/145
- fix: keep Remove on the right in the Japanese remove-book alert by @ktsu2i in https://github.com/ktsu2i/glint/pull/146
- fix: consume a scripted dialog answer before recording the dialog by @ktsu2i in https://github.com/ktsu2i/glint/pull/149
- refactor: split reader.css into common, pdf, and epub stylesheets by @ktsu2i in https://github.com/ktsu2i/glint/pull/147
- feat: simplify the empty library and add Command-O to add a book by @ktsu2i in https://github.com/ktsu2i/glint/pull/148

## [v0.8.0](https://github.com/ktsu2i/glint/compare/v0.7.1...v0.8.0) - 2026-11-30

### New Features
- feat: add a read-only MCP server by @ktsu2i in https://github.com/ktsu2i/glint/pull/123
### Other Changes
- fix: retry saving the reading position after a failed save by @ktsu2i in https://github.com/ktsu2i/glint/pull/121
- test: bring Go test coverage to 100% and require it by @ktsu2i in https://github.com/ktsu2i/glint/pull/125

## [v0.7.1](https://github.com/ktsu2i/glint/compare/v0.7.0...v0.7.1) - 2026-11-29

### Other Changes
- fix: show the remove-book confirmation as a destructive alert by @ktsu2i in https://github.com/ktsu2i/glint/pull/119

## [v0.7.0](https://github.com/ktsu2i/glint/compare/v0.6.1...v0.7.0) - 2026-11-29

### New Features
- feat: open web and email links in books in the default browser by @ktsu2i in https://github.com/ktsu2i/glint/pull/114
### Other Changes
- chore: use Conventional Commits prefix for tagpr commits by @ktsu2i in https://github.com/ktsu2i/glint/pull/115
- fix: polyfill Math.sumPrecise for PDF.js on Safari 18 by @ktsu2i in https://github.com/ktsu2i/glint/pull/118

## [v0.6.1](https://github.com/ktsu2i/glint/compare/v0.6.0...v0.6.1) - 2026-11-29

### Other Changes
- refactor: drop the legacy migration adoption by @ktsu2i in https://github.com/ktsu2i/glint/pull/79
- chore: remove code comments and fix the lint suppressions they hid by @ktsu2i in https://github.com/ktsu2i/glint/pull/81
- refactor: pass the primary screen to PlaceWindow explicitly by @ktsu2i in https://github.com/ktsu2i/glint/pull/82
- refactor: remount PdfReader per book instead of resetting its state by @ktsu2i in https://github.com/ktsu2i/glint/pull/83
- refactor: model bookmark and highlight locations as a union by @ktsu2i in https://github.com/ktsu2i/glint/pull/84
- fix: use ブックマーク instead of しおり in Japanese UI by @ktsu2i in https://github.com/ktsu2i/glint/pull/86
- feat: show page and preview when hovering the reader slider by @ktsu2i in https://github.com/ktsu2i/glint/pull/87
- perf: lazy-load PDF.js worker and readers to shrink the entry chunk by @ktsu2i in https://github.com/ktsu2i/glint/pull/88
- chore: enforce backend dependency direction with depguard by @ktsu2i in https://github.com/ktsu2i/glint/pull/90
- test: add property-based tests with rapid and fast-check by @ktsu2i in https://github.com/ktsu2i/glint/pull/91
- chore: add the verify skill and go tool verify to collect evidence by @ktsu2i in https://github.com/ktsu2i/glint/pull/92
- fix: translate PDF import and load errors by @ktsu2i in https://github.com/ktsu2i/glint/pull/93
- test: add Playwright end-to-end tests by @ktsu2i in https://github.com/ktsu2i/glint/pull/94
- ci: lock workflow dependencies with actions.lock by @ktsu2i in https://github.com/ktsu2i/glint/pull/95
- ci: run jactionlint with the pedantic profile and drop actionlint by @ktsu2i in https://github.com/ktsu2i/glint/pull/96
- feat: remember the page layout per book by @ktsu2i in https://github.com/ktsu2i/glint/pull/97
- chore: drop require-pnpm hooks in favor of devEngines by @ktsu2i in https://github.com/ktsu2i/glint/pull/98
- ci: report coverage on pull requests with octocov by @ktsu2i in https://github.com/ktsu2i/glint/pull/99
- test: cover the frontend fully and enforce 100% coverage by @ktsu2i in https://github.com/ktsu2i/glint/pull/100
- ci: give octocov enough time to comment on pull requests by @ktsu2i in https://github.com/ktsu2i/glint/pull/101
- test: reach full Go statement coverage by @ktsu2i in https://github.com/ktsu2i/glint/pull/102
- refactor: keep test-only library helpers out of production code by @ktsu2i in https://github.com/ktsu2i/glint/pull/103
- refactor: move Go tests to external test packages by @ktsu2i in https://github.com/ktsu2i/glint/pull/104
- chore: write all comments in English by @ktsu2i in https://github.com/ktsu2i/glint/pull/105
- chore: trim comments across the codebase by @ktsu2i in https://github.com/ktsu2i/glint/pull/106
- fix: translate RemoveBook errors and format mismatch in bookError by @ktsu2i in https://github.com/ktsu2i/glint/pull/107
- refactor: share the reader search shortcut through a common hook by @ktsu2i in https://github.com/ktsu2i/glint/pull/108
- fix: register the PDF reader keydown listener once by @ktsu2i in https://github.com/ktsu2i/glint/pull/109
- fix: load library search hit books in one query by @ktsu2i in https://github.com/ktsu2i/glint/pull/110
- docs: remove the roadmap from AGENTS.md by @ktsu2i in https://github.com/ktsu2i/glint/pull/111
- feat: add a setting to hide the reader toolbars when a book opens by @ktsu2i in https://github.com/ktsu2i/glint/pull/112
- docs: run frontend tests with coverage before finishing by @ktsu2i in https://github.com/ktsu2i/glint/pull/113

## [v0.6.0](https://github.com/ktsu2i/glint/compare/v0.5.2...v0.6.0) - 2026-11-28

### New Features
- feat: copy imported books into the library by @ktsu2i in https://github.com/ktsu2i/glint/pull/75
### Other Changes
- chore: position Glint as a general PDF / EPUB reader by @ktsu2i in https://github.com/ktsu2i/glint/pull/72
- chore: use a plain tagline for Glint by @ktsu2i in https://github.com/ktsu2i/glint/pull/74
- fix: separate the dev data directory from production by @ktsu2i in https://github.com/ktsu2i/glint/pull/76
- refactor: change module path to github.com/ktsu2i/glint by @ktsu2i in https://github.com/ktsu2i/glint/pull/77
- refactor: migrate the library schema with goose by @ktsu2i in https://github.com/ktsu2i/glint/pull/78

## [v0.5.2](https://github.com/ktsu2i/glint/compare/v0.5.1...v0.5.2) - 2026-11-28

### Other Changes
- feat: check for updates in the background on launch by @ktsu2i in https://github.com/ktsu2i/glint/pull/68
- docs: rewrite README for end users by @ktsu2i in https://github.com/ktsu2i/glint/pull/70
- docs: add app logo and restyle README header by @ktsu2i in https://github.com/ktsu2i/glint/pull/71

## [v0.5.1](https://github.com/ktsu2i/glint/compare/v0.5.0...v0.5.1) - 2026-11-28

### Other Changes
- fix: keep reading state in SQLite instead of localStorage by @ktsu2i in https://github.com/ktsu2i/glint/pull/59
- fix: normalize search text with NFKC and fold case consistently by @ktsu2i in https://github.com/ktsu2i/glint/pull/60
- refactor: split the frontend into app, features, and shared layers by @ktsu2i in https://github.com/ktsu2i/glint/pull/62
- refactor: move library and reader logic out of the app shell by @ktsu2i in https://github.com/ktsu2i/glint/pull/63
- refactor: share the reader chrome between the PDF and EPUB readers by @ktsu2i in https://github.com/ktsu2i/glint/pull/64
- refactor: split the readers into hooks and pdf/epub/common directories by @ktsu2i in https://github.com/ktsu2i/glint/pull/65
- refactor: split styles.css by feature by @ktsu2i in https://github.com/ktsu2i/glint/pull/66

## [v0.5.0](https://github.com/ktsu2i/glint/compare/v0.4.0...v0.5.0) - 2026-11-26

### New Features
- feat(reader): highlight selected text and review highlights in a panel by @ktsu2i in https://github.com/ktsu2i/glint/pull/50
- feat: remember the main window's size, position and state by @ktsu2i in https://github.com/ktsu2i/glint/pull/52
- feat: read EPUB books with foliate-js by @ktsu2i in https://github.com/ktsu2i/glint/pull/54
- feat: switch EPUB spreads and highlight EPUB text by @ktsu2i in https://github.com/ktsu2i/glint/pull/55
- feat: bookmark EPUB pages and read them aloud by @ktsu2i in https://github.com/ktsu2i/glint/pull/57
### Other Changes
- fix: keep the full-screen title bar as thin as a plain title bar by @ktsu2i in https://github.com/ktsu2i/glint/pull/53
- docs: restructure AGENTS.md around commands and boundaries by @ktsu2i in https://github.com/ktsu2i/glint/pull/58

## [v0.4.0](https://github.com/ktsu2i/glint/compare/v0.3.0...v0.4.0) - 2026-11-25

### New Features
- Redesign the reader and library with glass surfaces by @ktsu2i in https://github.com/ktsu2i/glint/pull/42
### Other Changes
- Strip the library down to its covers by @ktsu2i in https://github.com/ktsu2i/glint/pull/44
- feat(reader): hide the traffic lights with the reader toolbars by @ktsu2i in https://github.com/ktsu2i/glint/pull/45
- feat(library): find books by title in the library search by @ktsu2i in https://github.com/ktsu2i/glint/pull/46
- feat(reader): show the page layout icon on the view menu button by @ktsu2i in https://github.com/ktsu2i/glint/pull/47
- feat(library): sort the shelf by @ktsu2i in https://github.com/ktsu2i/glint/pull/48
- fix(reader): keep the read-aloud icon visible while reading by @ktsu2i in https://github.com/ktsu2i/glint/pull/49

## [v0.3.0](https://github.com/ktsu2i/glint/compare/v0.2.2...v0.3.0) - 2026-11-24

### New Features
- chore: migrate Glint to Wails v3 by @ktsu2i in https://github.com/ktsu2i/glint/pull/40

## [v0.2.2](https://github.com/ktsu2i/glint/compare/v0.2.1...v0.2.2) - 2026-11-24

### Other Changes
- refactor: replace GORM with sqlc for the library store by @ktsu2i in https://github.com/ktsu2i/glint/pull/35
- refactor: move Wails bindings into an app layer by @ktsu2i in https://github.com/ktsu2i/glint/pull/38
- docs: document backend architecture rules in AGENTS.md by @ktsu2i in https://github.com/ktsu2i/glint/pull/39

## [v0.2.1](https://github.com/ktsu2i/glint/compare/v0.2.0...v0.2.1) - 2026-11-24

### Other Changes
- docs: refresh AGENTS.md for the current reader-first state by @ktsu2i in https://github.com/ktsu2i/glint/pull/27
- chore: remove leftover APIs and unused plumbing by @ktsu2i in https://github.com/ktsu2i/glint/pull/29
- fix: skip rehashing unchanged books and keep bookmarks on content change by @ktsu2i in https://github.com/ktsu2i/glint/pull/30
- feat: back book search with an FTS5 trigram index by @ktsu2i in https://github.com/ktsu2i/glint/pull/31
- feat: generalize the page index into book segments by @ktsu2i in https://github.com/ktsu2i/glint/pull/32
- feat: unify segment indexing and resume unfinished books by @ktsu2i in https://github.com/ktsu2i/glint/pull/33

## [v0.2.0](https://github.com/ktsu2i/glint/compare/v0.1.5...v0.2.0) - 2026-11-24

### New Features
- chore: remove all AI features by @ktsu2i in https://github.com/ktsu2i/glint/pull/23
### Other Changes
- fix: open the library database on startup by @ktsu2i in https://github.com/ktsu2i/glint/pull/25
- chore: add golangci-lint by @ktsu2i in https://github.com/ktsu2i/glint/pull/26

## [v0.1.5](https://github.com/ktsu2i/glint/compare/v0.1.4...v0.1.5) - 2026-11-24

### Other Changes
- ci: lint GitHub Actions workflows with actionlint, jactionlint, ghalint and zizmor by @ktsu2i in https://github.com/ktsu2i/glint/pull/17
- chore(frontend): add strict lint, format, and dead-code checks by @ktsu2i in https://github.com/ktsu2i/glint/pull/19
- chore: remove CLAUDE.md symlink by @ktsu2i in https://github.com/ktsu2i/glint/pull/20
- chore: replace mise with aqua and a Go tool directive by @ktsu2i in https://github.com/ktsu2i/glint/pull/21
- chore: remove code comments by @ktsu2i in https://github.com/ktsu2i/glint/pull/22

## [v0.1.4](https://github.com/ktsu2i/glint/compare/v0.1.3...v0.1.4) - 2026-11-23

### Other Changes
- fix(release): make generate-appcast.sh executable by @ktsu2i in https://github.com/ktsu2i/glint/pull/15

## [v0.1.3](https://github.com/ktsu2i/glint/compare/v0.1.2...v0.1.3) - 2026-11-23

### Other Changes
- feat(update): add in-app updates with Sparkle by @ktsu2i in https://github.com/ktsu2i/glint/pull/13

## [v0.1.2](https://github.com/ktsu2i/glint/compare/v0.1.1...v0.1.2) - 2026-11-23

### Other Changes
- ci(release): switch from release-please to tagpr by @ktsu2i in https://github.com/ktsu2i/glint/pull/10
- ci(release): update the Homebrew tap after publishing a release by @ktsu2i in https://github.com/ktsu2i/glint/pull/12

## [0.1.1](https://github.com/ktsu2i/glint/compare/v0.1.0...v0.1.1) (2026-11-23)


### Bug Fixes

* **reader:** polyfill WeakMap upsert methods for pdfjs-dist 6.5 ([a79e86f](https://github.com/ktsu2i/glint/commit/a79e86f1fc174676570c3d53683aa4344dd118d8))
