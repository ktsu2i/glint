# Glint へのコントリビュート

[English](CONTRIBUTING.md)

バグ修正や小さな改善は歓迎します。新しい機能や動作の変更は、作業を始める前に [Issue](https://github.com/ktsu2i/glint/issues) で相談してください。Glint は読むことを中心にしたアプリなので、その方向に合わない変更はお断りすることがあります。設計やリポジトリの決まりごとは [AGENTS.md](AGENTS.md) にあります。

## バグを報告する

何をしようとしたか、何が起きたか、本来どうなってほしかったかを、Glint と macOS のバージョンと一緒に書いてください。著作権のある本は添付しないでください。特定のファイルでだけ起きる場合は、そのファイルの特徴を説明してください。

## 開発環境を用意する

macOS 13 以降と、次のものが必要です。

- Xcode Command Line Tools（`xcode-select --install`）
- [Go](https://go.dev/dl/)（`go.mod` に書かれたバージョン以降）
- [pnpm](https://pnpm.io/installation) 12（フロントエンドに必要な Node.js は pnpm がダウンロードします）
- [mise](https://mise.jdx.dev/)（`mise.toml` で固定しているその他の CLI ツール用）

```sh
git clone https://github.com/ktsu2i/glint.git
cd glint
mise install                              # golangci-lint、goose、hk、ワークフロー用 linter
hk install                                # ステージしたファイルを整形・lint する pre-commit フック
(cd frontend && pnpm install --frozen-lockfile)
go tool wails3 generate bindings -ts -i   # frontend/bindings は生成物でコミットしない
go tool wails3 dev                        # ライブリロード付きでアプリを起動
```

開発用のアプリは `Glint.dev` という名前で、データは `~/Library/Application Support/Glint.dev` に保存されます。インストール済みの Glint のデータとは分かれています。

## チェックを実行する

CI でも同じものを実行します。プルリクエストを出す前に、変更した部分に対応するものを実行してください。

| 変更したもの | コマンド |
| --- | --- |
| Go のコード | `go test ./...`、`golangci-lint run ./...` |
| SQL クエリやマイグレーション | `go tool sqlc generate`、`go tool sqlc diff` |
| Go サービスの公開メソッド | `go tool wails3 generate bindings -ts -i` のあと、フロントエンドのチェック |
| フロントエンド | `pnpm check`、`pnpm test:coverage`（カバレッジ 100% が必要）、`pnpm run build` |
| UI とデータベースをまたぐ操作の流れ | `pnpm test:e2e`（初回だけ `pnpm exec playwright install webkit`） |
| `.github/workflows` のワークフロー | `jactionlint`、`ghalint run`、`zizmor .` |
| lint と整形をまとめて | `hk check --all`（修正まで行うなら `hk fix --all`） |

`pnpm` のコマンドは `frontend/` で実行します。アプリをビルドするには `go tool wails3 build` を実行します。`build/bin/Glint.app` ができます。

テストは著作権のある本に依存させないでください。`frontend/testdata` の生成済みフィクスチャ（`pnpm fixture:pdf`、`pnpm fixture:epub`）を使ってください。

## コミットメッセージとプルリクエスト

- `feat/...`、`fix/...`、`docs/...`、`chore/...`、`refactor/...` という名前のブランチで作業してください。
- コミットメッセージ、プルリクエストのタイトルと説明は、英語で [Conventional Commits](https://www.conventionalcommits.org/)（`feat:`、`fix:`、`docs:`、`refactor:`、`chore:`）に沿って書いてください。
- 1 つのプルリクエストには 1 つの変更だけを入れてください。何が問題だったか、変更後にどう動くか、どう確認したかを書き、UI を変えた場合はスクリーンショットを付けてください。
- バージョンと `CHANGELOG.md` は編集しないでください。リリースは [tagpr](https://github.com/Songmu/tagpr) で管理しています。
- AI を使ってコードやプルリクエストを書いてもかまいません。提出する前に自分で見直し、AI を使ったことを書いてください。

コントリビュートした内容は [MIT License](LICENSE) で公開されることに同意したものとみなします。
