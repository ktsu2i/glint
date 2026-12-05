# create-pr

[日本語](README.ja.md)

A skill for opening a pull request for the current branch. The agent checks the branch and commits, runs the checks CI runs for the changed files, pushes, and writes the title and description in English following `.github/pull_request_template.md` (Summary, Validation, AI disclosure).

- `SKILL.md`: instructions for agents

## Using it

Ask "create a PR", or use `/create-pr` in Claude Code. `.agents/skills/create-pr` links to this directory for other agents.

The agent:

1. Checks that the branch is not `main` and follows the naming rules, and that the commits are English Conventional Commits. If the branch already has an open pull request, it updates that one.
2. Runs the checks from "Before you finish" in `AGENTS.md` that match the changed files. It stops instead of opening a pull request with a known failure.
3. Pushes the branch and creates the pull request with `gh pr create`.
4. Reports the URL, the checks it ran, and anything it could not check.

It never merges the pull request.
