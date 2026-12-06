---
name: commit
description: "Commit work in Glint: make sure it is on a feat/, fix/, docs/, chore/, or refactor/ branch rather than main, stage only what belongs to the change, and write an English Conventional Commits message. Use whenever you are about to commit, start a branch for new work, or the user asks to commit or save changes in git."
---

# Commit

Every commit lands on a topic branch and has an English Conventional Commits message. Pull requests are opened with the `create-pr` skill.

## 1. Be on a topic branch

```bash
git status -sb
```

- Never commit to `main`. If you are on `main`, create a branch from the latest `origin/main` before committing: `git fetch origin && git switch -c <type>/<short-name> origin/main` (uncommitted changes come along).
- Name it `<type>/<short-kebab-name>`, where `<type>` is one of `feat`, `fix`, `docs`, `chore`, `refactor` and matches the commit type below: `fix/epub-bookmark-progress`, `chore/commit-skill`.
- If the current branch already has a merged or closed pull request (`gh pr view --json state`), start a new branch from `origin/main` instead of adding to it.
- If you are on another topic branch and the work is unrelated to it, ask the user before mixing it in.

## 2. Stage only the change

- Stage files by path (`git add <paths>`), not `git add -A`, and check `git diff --cached --stat` before committing.
- Leave out unrelated changes and anything the user did not ask to include; mention them instead. Do not revert them.
- Never commit `docs/` (local-only, gitignored), secrets or `.env` files, generated code (`frontend/bindings`), or hand edits to the version or `CHANGELOG.md` (tagpr manages releases).
- The hk pre-commit hook formats and lints staged files and stages its fixes. If it fails, fix the cause and commit again; do not skip it with `--no-verify`.

## 3. Write the message

English, [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>: <subject>

<optional body: why, wrapped at ~72 columns>

<the attribution lines the session gives>
```

| Type | For |
| --- | --- |
| `feat` | a user-visible feature or behavior |
| `fix` | a bug fix |
| `docs` | documentation only (`README`, `AGENTS.md`, `CONTRIBUTING.md`) |
| `refactor` | code change with no behavior change |
| `chore` | tooling, dependencies, CI, skills, config |

`test:`, `perf:`, `ci:`, and `build:` are fine when they fit better.

- Subject: imperative, lowercase after the colon, no trailing period, under ~72 characters (`fix: keep the reading position after relinking a book`).
- No scope unless it helps; the history mostly has none.
- Do not name other projects or people as the source of an idea.
- Pass the message with a heredoc or `-F <file>` so backticks and newlines survive the shell.

One logical change per commit. Follow-up fixes on the same branch get their own commits; do not amend or force-push commits that are already pushed unless the user asks.
