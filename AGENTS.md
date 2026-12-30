# AGENTS.md

A guide for agents working on Glint. Human-facing docs (feature list, installation, release process) live in `README.md` / `README.ja.md` and are not repeated here.

## Project overview

Glint is a macOS desktop app that makes PDFs and EPUBs easier to read. It is not limited to technical books. Reading, not chat, is the core.

- Implemented: PDF / EPUB readers and the library, full-text search within a book and across the library, highlights, bookmarks, read aloud, appearance and UI language settings, auto-update via Sparkle, and a read-only MCP server (`Glint mcp`). See the README for details.
- `ios/` is a separate SwiftUI app for iPhone with the same features where iOS allows. It shares the migrations, the EPUB page code, and the translations with the desktop app, but no Go code. See `ios/README.md`.
- AI / LLM features were intentionally removed in #23, along with the chat sidebar, LLM gateway, and provider settings. Do not build chat UI or LLM integrations unless explicitly asked.
- The MCP server lets external AI clients read the library. Glint itself never calls an LLM. Keep every MCP tool read-only: the server opens the database with `library.OpenReadOnly` and reads through `books.Reader`.

## Commands

```bash
# Go
go test ./...
golangci-lint run ./...
golangci-lint fmt ./...
go tool sqlc generate                     # after changing queries / migrations
goose -dir migrations -s create <name> sql   # add a migration (goose is pinned in mise.toml)
go tool sqlc diff                         # check that generated code is up to date
go tool wails3 generate bindings -ts -i   # after changing exported methods of a Go service

# Frontend (pnpm only; npm fails on purpose)
cd frontend
pnpm install --frozen-lockfile
pnpm test
pnpm test:coverage  # same as CI; fails below 100% coverage
pnpm test:e2e       # bddgen, then Playwright WebKit against a server-mode build (builds it first)
pnpm check          # typecheck + vp lint + vp fmt --check + knip
pnpm lint:fix
pnpm format
pnpm run build

# App
mise run dev           # run with live reload
mise run build         # build build/bin/Glint.app (tasks are defined in mise.toml)
go tool verify help   # drive a server-mode build for verification (see the verify skill in .claude/skills/verify)

# iOS (needs Xcode 27)
mise run ios:prepare   # build the EPUB page, translations, and icons into ios/
mise run ios:test      # Swift unit and UI tests on a simulator (GLINT_IOS_DEVICE picks another)

# Tools and git hooks (versions in mise.toml and mise.lock; hook config in hk.pkl)
mise install && hk install   # once per clone: install tools and the pre-commit hook
hk check --all               # run every lint and format check on the whole repo
hk fix --all                 # apply every fixer on the whole repo
```

- CLI tools (golangci-lint, goose, hk, and the workflow linters) are pinned in `mise.toml` with checksums in `mise.lock`; CI installs them with `jdx/mise-action`. After changing a version, run `mise lock --platform linux-x64,linux-arm64,macos-arm64,macos-x64`. mise 2026.12.3 or later is required.
- The hk pre-commit hook formats and lints staged files (golangci-lint, oxfmt, oxlint, typecheck, sqlc, workflow linters, shellcheck) and stages the fixes. It does not run tests, knip, or `gh actions-lock --verify`; run those yourself.

- `frontend/bindings` is generated and not committed. In a fresh checkout, generate bindings before running frontend tests or checks.
- Migrations use goose. The app applies them on startup; the CLI is only for creating files and checking a local database, e.g. `goose -dir migrations sqlite3 ~/Library/Application\ Support/Glint.dev/library.sqlite3 status` (or `down` to roll back the last one while iterating).
- CI (Linux, `CGO_ENABLED=0`) runs Go tests, lint, and bindings generation with `-tags server`. The tag is not needed locally on macOS. The e2e job builds a `-tags 'server verify'` binary in the workflow and runs `pnpm test:e2e` against it with `GLINT_E2E_BINARY`.

### Before you finish

Run the same checks as CI for whatever you changed.

- Go code: `go test ./...`, `golangci-lint run ./...`, `golangci-lint fmt ./...`
- Queries / migrations: `go tool sqlc generate`, then `go tool sqlc diff`
- Exported methods of a Go service: regenerate bindings, then run the frontend checks
- Frontend: `pnpm check`, `pnpm test:coverage` (not just `pnpm test`: CI requires 100% coverage), `pnpm run build`
- `ios/`, `frontend/ios`, migrations, or the frontend files it shares: `mise run ios:prepare`, then `mise run ios:test`. CI does not run these.
- User flows across the UI, the Wails boundary, and SQLite: `pnpm test:e2e`
- `.github/workflows`: `arbitre`, `zizmor .` (versions pinned in `mise.toml`). Pin `uses:` to a full-length commit SHA with the version in a comment (`actions/checkout@<sha> # v6.0.2`), and also lock it in the workflow lockfile `.github/workflows/actions.lock`. After adding a workflow or changing any `uses:`, run `gh actions-lock --no-narrow` (the `github/gh-actions-lock` gh extension) to update the lockfile; without `--no-narrow` it rewrites SHA pins to tags. Then run `gh actions-lock --verify`, which CI also runs. The `sha-as-ref` warnings are expected. Never edit `actions.lock` by hand.
- Dialogs in `internal/app`: also `go test -tags verify ./internal/app/...` (the `verify` build answers dialogs from files)
- UI or persisted behavior: drive the running app with the `verify` skill (`.claude/skills/verify/SKILL.md`) and report the evidence: screenshots, SQL rows, and state after `restart-app`

## Working conventions

- Communicate with the user in Japanese. Technical terms, API names, type names, file names, and identifiers can stay in English.
- When the user explicitly asks for a change, implement it instead of stopping at a proposal.
- Stay within the requested scope. Avoid unnecessary abstractions and large refactors.
- Match the existing style of code and config files.
- Write all comments in English: code, config files, workflows, scripts, and lint suppression reasons. User-facing strings and translations stay in their language. Gherkin scenarios (`frontend/e2e/features/*.feature`) are in English too.
- Write Markdown docs in Japanese, except this file, `CONTRIBUTING.md`, `SECURITY.md`, skills under `.claude/skills/` (`SKILL.md` and references), and `frontend/testdata/README.md`, which are in English. A skill's human-facing `README.md` (English) has a Japanese `README.ja.md`; update both together. When changing the README, update both `README.md` (English) and `README.ja.md` (Japanese).

### Git / PRs

- Commit with the `commit` skill (`.claude/skills/commit/SKILL.md`): work on `feat/...`, `fix/...`, `docs/...`, `chore/...`, or `refactor/...` branches, never directly on `main`, with English Conventional Commits messages (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, etc.).
- Write PR titles and descriptions in English. Releases are managed by tagpr, so do not edit the version or `CHANGELOG.md` by hand.
- Open pull requests with the `create-pr` skill (`.claude/skills/create-pr/SKILL.md`): it runs the checks for what changed and follows `.github/pull_request_template.md`.

### Boundaries

- **Always:** run the checks above for what you changed, add tests for new usecases and store code, add a new numbered migration for schema changes.
- **Ask first:** adding dependencies, schema changes that rebuild existing tables, changing the CSP or other security settings, changing CI / release workflows.
- **Never:** hand-edit generated code (`internal/library/librarydb`, `frontend/bindings`), edit existing migrations, commit `docs/` (gitignored and local-only; reading it as design notes is fine), commit secrets, or revert changes the user may have made.

## Repository layout

```text
main.go                    Starts the Wails app, wires dependencies, binds services; `Glint mcp` runs the MCP server instead
cmd/verify                 CLI that drives a server-mode build in WebKit for verification (`go tool verify`)
internal/app               Services bound to Wails (BooksService, SettingsService), DTOs, native dialogs, error i18n
internal/mcp               Read-only MCP tools over stdio, for AI clients (no Wails)
internal/books             Book usecases (import, open, relink, search, covers, highlights, bookmarks) and PDF / EPUB parsing
internal/library           SQLite store (books, reading position, book segments and full-text search, highlights, bookmarks, app settings)
internal/library/queries   sqlc queries (`*.sql`)
internal/library/librarydb Go code generated by sqlc (do not edit by hand)
internal/settings          Appearance and language settings
internal/assetserver       Serves local books and covers through tokenized URLs
internal/sqlite            Applies embedded goose migrations
internal/update            Sparkle (only enabled on `darwin` with the `sparkle` build tag)
migrations/                Numbered goose SQL migrations
frontend/src/main.tsx      Entry point: renders the main window or the settings window
frontend/src/app           App shell: switches between the library, search, and reader views
frontend/src/features      library / reader / settings, each with its own `api.ts` binding wrappers
frontend/src/shared        Wails wrappers used app-wide (`api`), PDF.js loading (`pdf`), i18n, shared components
frontend/ios               The EPUB page the iOS app shows in a web view (`pnpm build:ios`)
frontend/bindings          Bindings generated by Wails (do not edit or commit)
frontend/testdata          Committable generated PDF and EPUB fixtures
frontend/e2e               Playwright end-to-end tests and the fixture that runs Glint for them
frontend/e2e/features      Gherkin scenarios (`*.feature`), with their step definitions in `frontend/e2e/steps`
```

```text
ios/Glint/Store            SQLite store on the desktop schema (runs the files in migrations/) and full-text search
ios/Glint/Books            Import, EPUB and PDF parsing, covers
ios/Glint/Library, Reader, Settings   Screens and their models
ios/GlintTests, GlintUITests          Swift Testing unit tests and XCUITest flows, on the fixtures in frontend/testdata
```

- A migration has to work in both apps. The iOS migrator reads the goose files itself, so keep to the goose annotations already in use.
- iOS strings come from the desktop dictionaries; the ones only iOS needs are in `ios/Glint/Shared/L10n.swift`.

### How book data flows

- PDF: text extraction and cover generation run in the frontend with PDF.js, and the results are saved to the backend through Wails.
- EPUB: parsing, text extraction, and cover extraction run in Go. Rendering uses foliate-js in the frontend (a git dependency pinned to a commit), which fetches the EPUB from `/book/<token>` and renders it in a `blob:` URL iframe.
- Searchable text is stored in `book_segments` (pages for PDF, sections for EPUB) and searched through the FTS5 (trigram) table `book_segments_fts`.
- Highlights are stored in `book_highlights`, located either by on-page rectangles (`rects`) for PDF or by CFI (`cfi`) for EPUB, never both.
- Bookmarks are stored in `book_bookmarks`: page number for PDF; CFI of the page start plus position within the whole book (`progress`) for EPUB.

## Architecture

The Go backend is split vertically into feature packages, with the Wails boundary isolated in `internal/app`. In layered-architecture terms, `internal/app` is the handler, feature packages are usecases and models, and `internal/library` is the repository.

### Dependency direction

```text
main.go ─→ internal/app ─→ feature packages (books, settings) ─→ internal/library
   │            │                                             └→ internal/sqlite
   │            └→ internal/assetserver (platform adapter)
   └→ internal/mcp ─→ internal/books (read-only Reader) ─→ internal/library
```

- Reverse imports are forbidden. Feature packages must not import `internal/app`, and `internal/library` must not import feature packages.
- Keep dependencies between feature packages minimal and never circular.
- Only `main.go` and `internal/app` may import Wails v3 `application` / `events`. `main.go` assembles the app, windows, and services, and manages their lifecycle.
- golangci-lint `depguard` rules in `.golangci.yml` enforce these rules. When adding a feature package, add it to the `features` rule.

### `internal/app` (Wails binding layer)

Every exported method of a bound struct is exposed to the frontend as a TypeScript binding.

- **Does:** native dialogs (file pickers, confirmations), translating errors into the user's language, converting to DTOs, registering URLs with the asset server, emitting Wails events.
- **Does not:** business logic, SQL, file parsing. Delegate those to feature package usecases.
- Return DTOs defined in `internal/app` (with json tags), never domain types such as `library.Book`.
- Keep methods not meant for the frontend unexported. The Wails context is received by the shared `base` in `ServiceStartup` (a lifecycle hook that v3 excludes from bindings). Do not export any other internal method.
- Methods that open dialogs return `errNotReady` when called before startup.
- Translate errors by matching sentinel errors with `errors.Is`, and write both English and Japanese (`localizer`). Return untranslated errors as-is.
- Do not trust values from the frontend; validate them in the usecase. Decode transport formats such as data URLs in `internal/app` before passing them to the usecase.

### Feature packages (usecases and domain)

`internal/books`, `internal/settings`, and any feature package added later.

- Do not depend on Wails, `internal/app`, or `internal/assetserver`.
- Take `ctx context.Context` as the first argument. Do not store a context in a struct.
- Accept plain values such as paths and IDs. Dialogs and user confirmations happen in `internal/app`; usecases only receive the result.
- Return domain types. Report failures the user can act on with package-level sentinel errors (`var ErrXxx = errors.New(...)`), so they still match with `errors.Is` after wrapping with `fmt.Errorf("...: %w", err)`.
- Hold no user-facing strings (Japanese or English).

### `internal/library` (store)

- Only reads and writes SQLite. Queries are generated by sqlc; hand-write only dynamic queries with `database/sql`, such as a search whose number of conditions varies (e.g. `matchingSegments` in `segments.go`).
- Also validate input format (length, range) in the store and return sentinel errors.

### Interfaces

- Define interfaces in the consuming package, and only when needed. Do not create an interface per repository.
- Limit them to things you want to fake in tests (native dialogs, external processes, clocks, etc.) or implementations that need to be swappable. Examples: `dialogs` in `internal/app`, `LoadedStore` in `internal/settings`.
- If LLM providers, embedding providers, or vector stores are introduced, use them through interfaces, never coupled to a concrete implementation or to the UI.

### Long-running work

Build long-running work as follows:

- The usecase takes `ctx` and stops midway when it is cancelled.
- Start and stop it from the service's `ServiceStartup` / `ServiceShutdown` and `OnShutdown` in `main.go`, and stop it on exit.
- Push progress and completion from `internal/app` to the frontend with Wails events. Do not make the frontend poll.

### Frontend

The frontend mirrors the backend: one directory per feature, with dependencies pointing one way.

```text
src/main.tsx ─→ src/app ─→ src/features/* (library, reader, settings) ─→ src/shared
```

- Features must not import each other or `src/app`, and `src/shared` must not import features or `src/app`. When two features need the same thing, move it to `src/shared` or combine them in `src/app`.
- Only `api.ts` in a feature and `src/shared/api` call the generated bindings. They cast binding types to the frontend types and turn `null` slices into empty arrays.
- Calls and types used by one feature go in its `api.ts`. Types several features share (`BookFile`, `BookSummary`) go in `src/shared/api/books.ts`, and app-wide settings in `src/shared/api/settings.ts`.
- oxlint `no-restricted-imports` in the `lint` block of `frontend/vite.config.ts` enforces these rules. When adding a feature directory, add a scope for it to `importScopes`.
- Import modules directly; do not add barrel `index.ts` files.
- The reader is split into `features/reader/pdf`, `features/reader/epub`, and `features/reader/common`. UI and hooks both readers share (bars, side sheet, lists, highlight toolbars, view menu, search, saved bookmarks and highlights, read aloud) live in `common`; change them there rather than in one reader. `pdf` and `epub` must not import each other, and `common` imports neither.
- Keep components focused on wiring and markup. Put stateful logic (loading, saving, timers, DOM listeners) in `use*` hooks next to the component, and test hooks with generic logic directly.
- Effects (`useEffect`, `useLayoutEffect`, `useInsertionEffect`) are only for syncing with something outside React, and lint allows them only in the files listed in `effectFiles` in `frontend/vite.config.ts`. Reach first for computing during render, event handlers, `useEventListener` / `useTimeout` (`src/shared/lib`), `useLoadedStore` or `useSyncExternalStore`, `use()` with a promise started by an event, `useEffectEvent`, or a callback ref. Add a file to `effectFiles` only for a real outside sync, under the comment that fits it.
- Translations live in `src/shared/i18n/locales` (`en.ts` defines the keys, `ja.ts` must cover all of them).
- Styles are plain CSS next to what they style: tokens, base elements, and glass surfaces in `src/app/global.css` (imported first in `main.tsx`), and one stylesheet per feature (`library.css`, `reader.css`, `settings.css`) imported by its screen. Later stylesheets build on earlier ones, so keep `global.css` first.

### Adding a new feature

Build a new feature in this order:

1. Write the usecase, domain types, and sentinel errors in `internal/<feature>`, with tests.
2. If persistence is needed, add a new numbered migration in `migrations/`, write queries in `internal/library/queries`, and run `go tool sqlc generate`.
3. Add the bound service and DTOs in `internal/app`, with dialogs, translations, and DTO conversion. Embed `base` in the service.
4. Wire it in `main.go` and register it with `application.NewService` and `RegisterService`.
5. Regenerate bindings with `go tool wails3 generate bindings -ts -i` and call them through a wrapper in the feature's `api.ts` under `frontend/src/features/<feature>`.

## Tech stack and gotchas

- Desktop shell: Wails v3 (macOS 13+). The Wails CLI and sqlc are `go.mod` tool dependencies, run with `go tool`.
- Frontend: React 19 + TypeScript + Vite+ (`vite-plus`), pnpm. Vite+ bundles Vite, Vitest, Oxlint, and Oxfmt under the `vp` command, pinned together by the `vite-plus` version in the pnpm catalog (`frontend/pnpm-workspace.yaml`); `pnpm exec vp toolchain` shows the bundled versions. Lint and format config lives in the `lint` and `fmt` blocks of `frontend/vite.config.ts`. Import test APIs from `vite-plus/test`. Detect unused code with knip.
- Backend: Go. Lint and format with golangci-lint (`.golangci.yml`).
- Store: SQLite (`glebarez/go-sqlite`, the pure Go modernc SQLite, via `database/sql`). Schema changes go in a new numbered file in `migrations/`.
- **Migrations:** goose SQL files (`NNNNN_name.sql`, sequential, created with `goose create -s`). Each file needs `-- +goose Up` and a `-- +goose Down` that undoes it (`migrations_test.go` rolls every migration back and reapplies it). Wrap triggers and other statements containing `;` in `-- +goose StatementBegin` / `-- +goose StatementEnd`. Each migration runs in a transaction; use `-- +goose NO TRANSACTION` only when a statement cannot run in one, such as `PRAGMA foreign_keys` around a table rebuild.
- Search: SQLite FTS5 (trigram tokenizer). To improve full-text search, stay in SQLite; do not add a separate search engine.
- **sqlc SQLite parser limits:** write FTS5 `MATCH` against a column, not the table name (`book_segments_fts.text MATCH ?`), order by the `rank` column instead of `bm25()`, and alias every table in nested subqueries.
- **EPUB CSP:** the foliate-js iframe needs `allow-scripts` because of WebKit. Scripts inside EPUBs are therefore blocked by the production CSP (`script-src 'self'` in `frontend/vite.config.ts`) and stripped on load (`guardEpubContent` in `epubContent.ts`). Do not loosen the CSP. The dev server does not apply the CSP, so working in dev does not mean it is safe.

## Testing

- Go tests use testify and `t.Context()` (enforced by golangci-lint `forbidigo` / `usetesting`).
- Write Go tests in an external test package (`package foo_test`, `package main_test` for commands). When a test needs an unexported identifier, expose it in `export_test.go` (`package foo`, with a matching build tag for tagged tests named `<name>_export_test.go`, such as `verify_export_test.go`) through aliases, accessors, or thin wrappers; keep test fakes and helpers in the `_test` package.
- Keep test-only Go code out of the production build: do not export a function or method only for tests. Keep it unexported, or define it in a `_test.go` file. Tests in other packages use the same exported API as production code.
- Feature packages: test usecases against a real SQLite database (`t.TempDir()`) and generated fixtures, and assert domain types and sentinel errors (`assert.ErrorIs`).
- `internal/app`: use fake dialogs and check DTO conversion, asset URL serving, error translation, and handling of dialog cancellation and failure.
- Frontend: Vitest and Testing Library. Put tests next to the file under test as `*.test.ts(x)`.
- End-to-end: Gherkin scenarios run by Playwright (`@playwright/test`) through playwright-bdd, run with `pnpm test:e2e`. `globalSetup` builds bindings, the frontend, and a `-tags 'server verify'` binary; set `GLINT_E2E_BINARY` to reuse an existing build. The `glint` fixture starts a fresh app per test on a temporary `HOME`, and offers `answerOpenFile`, `answerConfirm`, `lastDialog`, `sql`, and `restart`. Run `pnpm exec playwright install webkit` once. Add a scenario for a user flow that must not regress; keep one-off proof in the `verify` skill.
- Scenarios: write user flows as Gherkin scenarios in `frontend/e2e/features/*.feature` with step definitions in `frontend/e2e/steps/*.ts`, run by playwright-bdd. `bddgen` (part of `pnpm test:e2e`) generates Playwright tests into `.features-gen/` (gitignored, never edit). Steps use `createBdd(test)` with the `test` from `e2e/fixtures.ts`, so they get the same `glint` fixture. Keep scenarios in the user's words (what they do and see) and put locators, SQL checks, and waits in the steps. Reuse an existing step before adding a new one. Shared steps (opening books, restarting, PDF pages, EPUB chapters, settings) live in `steps/common.ts`; the rest go in the step file named after their feature.
- Do not write tests that depend on copyrighted books or private files. Use the committable generated PDF and EPUB (`frontend/testdata`, `pnpm fixture:pdf`, `pnpm fixture:epub`).

## Product principles

- Reading first: the reader is the main screen; everything else supports reading.
- Local first: books, search indexes, and reading state are stored locally. The only network traffic is the update check.

## Security / privacy

- Treat book content as copyrighted material provided by the user. Do not generate long verbatim quotes.
- If LLM features are reintroduced, show the user what will be sent externally, redact before sending, and store API keys in the OS credential store.
