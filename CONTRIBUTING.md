# Contributing to Glint

[日本語](CONTRIBUTING.ja.md)

Bug fixes and small improvements are welcome. For a new feature or a change in behavior, open an [issue](https://github.com/ktsu2i/glint/issues) to discuss it before you start. Glint focuses on reading, so a change that does not fit may be declined. For architecture and repository conventions, see [AGENTS.md](AGENTS.md).

## Report a bug

Say what you were trying to do, what happened, and what you expected, with your Glint and macOS versions. Do not attach copyrighted books; if a bug only happens with one file, describe the file instead.

## Set up a checkout

You need macOS 13 or later and:

- Xcode Command Line Tools (`xcode-select --install`)
- [Go](https://go.dev/dl/), the version in `go.mod` or later
- [pnpm](https://pnpm.io/installation) 12, which downloads the Node.js version the frontend needs
- [mise](https://mise.jdx.dev/), for the other CLI tools pinned in `mise.toml`

```sh
git clone https://github.com/ktsu2i/glint.git
cd glint
mise install                              # golangci-lint, goose, hk, and workflow linters
hk install                                # pre-commit hook that formats and lints staged files
(cd frontend && pnpm install --frozen-lockfile)
go tool wails3 generate bindings -ts -i   # frontend/bindings is generated, not committed
go tool wails3 dev                        # run the app with live reload
```

The development app is `Glint.dev` and keeps its data in `~/Library/Application Support/Glint.dev`, apart from an installed Glint.

## Run the relevant checks

CI runs these, so run the ones for what you changed before opening a pull request.

| Change | Commands |
| --- | --- |
| Go code | `go test ./...`, `golangci-lint run ./...` |
| SQL queries or migrations | `go tool sqlc generate`, `go tool sqlc diff` |
| Exported methods of a Go service | `go tool wails3 generate bindings -ts -i`, then the frontend checks |
| Frontend | `pnpm check`, `pnpm test:coverage` (100% coverage is required), `pnpm run build` |
| User flows across the UI and the database | `pnpm test:e2e` (run `pnpm exec playwright install webkit` once) |
| Workflows in `.github/workflows` | `jactionlint`, `ghalint run`, `zizmor .` |
| Everything lint and format | `hk check --all`, or `hk fix --all` to apply fixes |

Run `pnpm` commands in `frontend/`. To build the app bundle, run `go tool wails3 build`; it writes `build/bin/Glint.app`.

Tests must not depend on copyrighted books. Use the generated fixtures in `frontend/testdata` (`pnpm fixture:pdf`, `pnpm fixture:epub`).

## Commit messages and pull requests

- Work on a branch named `feat/...`, `fix/...`, `docs/...`, `chore/...`, or `refactor/...`.
- Write commit messages, pull request titles, and descriptions in English with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
- Keep a pull request focused on one change. Explain the problem, the resulting behavior, and how you checked it; add screenshots for UI changes.
- Do not edit the version or `CHANGELOG.md`. Releases are managed by [tagpr](https://github.com/Songmu/tagpr).
- Using AI to write code or a pull request is fine. Review it yourself before submitting, and say that AI contributed.

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
