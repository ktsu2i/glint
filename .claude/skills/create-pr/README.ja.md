# create-pr

[English](README.md)

今のブランチから pull request を作るための skill。agent はブランチとコミットを確かめ、変更したファイルに応じて CI と同じチェックを実行し、push してから、`.github/pull_request_template.md`（Summary、Validation、AI の利用の明記）に沿ってタイトルと説明を英語で書く。

- `SKILL.md`：agent 向けの指示

## 使い方

「PR を作って」と頼むか、Claude Code なら `/create-pr` を使う。Claude 以外の agent 向けに、`.agents/skills/create-pr` からこのディレクトリへ symlink を張ってある。

agent は次の順に進める。

1. ブランチが `main` ではなく命名規則に沿っているか、コミットが英語の Conventional Commits か確かめる。そのブランチに open な pull request があれば、新しく作らずにそれを更新する。
2. `AGENTS.md` の「Before you finish」から、変更したファイルに合うチェックを実行する。失敗が残っているときは pull request を作らずに止まる。
3. ブランチを push し、`gh pr create` で pull request を作る。
4. pull request の URL、実行したチェック、確かめられなかったことを報告する。

pull request をマージすることはない。
