---
name: create-pr
description: "Open a pull request for the current Glint branch: check the branch and commits, run the checks CI runs for what changed, push, and write the title and description in English following the repository's pull request template. Use when asked to create, open, or update a pull request, or to push work for review."
---

# Create a pull request

Open a pull request against `main` that a reviewer can trust without asking follow-up questions: focused on one change, checked the way CI checks it, and described in the shape of `.github/pull_request_template.md`.

Never merge the pull request, and never push to `main`.

## 1. Check the branch

```bash
git fetch origin
git status -sb
git log --oneline origin/main..HEAD
git diff --stat origin/main...HEAD
```

- If you are on `main`, create a branch first: `feat/...`, `fix/...`, `docs/...`, `chore/...`, or `refactor/...`, matching the kind of change.
- If the branch already has a pull request (`gh pr view --json url,state`), and it is open, update it instead of creating another (step 5). If it was merged or closed, start a new branch from `origin/main` rather than reusing it.
- Commit uncommitted work that belongs to the change. Leave unrelated changes, and anything the user did not ask to include, out of the pull request and mention them.
- Commit messages are English Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`), ending with the attribution lines the session gives.
- Never commit `docs/` (local-only, gitignored), secrets, `.env` files, generated code (`frontend/bindings`), or hand edits to the version or `CHANGELOG.md` (tagpr manages releases).
- Keep one change per pull request. If the diff mixes unrelated changes, ask the user before splitting or continuing.
- If `main` has moved and the branch conflicts with it, rebase onto `origin/main` before pushing. Do not rewrite a branch someone else has pushed to without asking.

## 2. Run the checks for what changed

Use the changed paths from `git diff --name-only origin/main...HEAD` and run the matching checks from "Before you finish" in `AGENTS.md`:

| Changed | Run |
| --- | --- |
| Go code | `go test ./...`, `golangci-lint run ./...`, `golangci-lint fmt ./...` |
| `internal/library/queries`, `migrations/` | `go tool sqlc generate`, `go tool sqlc diff` |
| Exported methods of a bound Go service | `go tool wails3 generate bindings -ts -i`, then the frontend checks |
| `frontend/` | in `frontend/`: `pnpm check`, `pnpm test:coverage`, `pnpm run build` |
| User flows across UI, Wails, and SQLite | `pnpm test:e2e` |
| `.github/workflows` | `jactionlint`, `ghalint run`, `zizmor .`, `gh actions-lock --verify` |
| Dialogs in `internal/app` | `go test -tags verify ./internal/app/...` |
| UI or persisted behavior | the `verify` skill, keeping its evidence for the description |

Docs-only or skill-only changes need no test run; `hk check` on the changed files is enough.

If a check fails, fix it and commit the fix. If it cannot be fixed within the change, stop and tell the user rather than opening the pull request with a known failure. Write down what you ran and the result; it goes into Validation.

## 3. Push

```bash
git push -u origin HEAD
```

## 4. Write the title and description

**Title:** an English Conventional Commits subject, the same style as the commits (`fix: keep the reading position after relinking a book`). For a single-commit branch, the commit subject is usually right.

**Description:** follow `.github/pull_request_template.md`, in English. Write it to a file in the scratchpad and pass it with `--body-file`, so Markdown and backticks survive the shell.

```markdown
## Summary

<The problem and the resulting behavior, in a sentence or two. Then a short list of what changed, by file or area, when there is more than one part. Link the issue with "Closes #N" when there is one.>

## Validation

<What you actually ran and saw: commands and their results, verify evidence (screenshots, SQL rows, state after restart-app). Say plainly what was not checked and why.>

<the AI attribution line the session gives>
```

- Describe what the change does and why, for a reviewer who has not seen the conversation. Do not narrate how the work went.
- Only claim checks you ran in this session. Do not write "tests pass" for tests you did not run.
- For UI changes, attach screenshots or describe the verify evidence.
- Do not name other projects or people as the source of an idea.
- Do not write a bare `@name` unless you mean to notify that GitHub user; put code like `@types/node` in backticks.
- Do not quote copyrighted book text.

## 5. Create or update the pull request

```bash
gh pr create --base main --title "<title>" --body-file <file>
```

For an existing open pull request, push the new commits, then update the description if it no longer matches: `gh pr edit --title "<title>" --body-file <file>`.

## 6. Report

Tell the user, in Japanese, the pull request URL, the checks you ran and their results, and anything you left out or could not check. Do not merge, and do not enable auto-merge unless the user asks.
