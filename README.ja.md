<h1 align="center">
  <img src="assets/logo.png" alt="Glint のロゴ" width="128">
  <br>Glint
</h1>

<p align="center">
  <a href="https://github.com/ktsu2i/glint/releases/latest"><img src="https://img.shields.io/github/v/release/ktsu2i/glint?style=flat&label=release" alt="最新リリース"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="ライセンス: MIT"></a>
  <img src="https://img.shields.io/badge/macOS-13%2B-lightgrey?style=flat&logo=apple" alt="macOS 13 以降">
</p>

<p align="center">
  <sub><a href="README.md">English</a> · <strong>日本語</strong></sub>
</p>

<h2 align="center">AI と一緒に読める、ミニマルな電子書籍リーダー。</h2>

<p align="center">
  オープンソース。PDF と EPUB を Mac の中の本棚に。MCP サーバーを内蔵していて、AI が本を検索して読めます。
</p>

<h3 align="center"><a href="https://github.com/ktsu2i/glint/releases/latest"><ins>Glint をダウンロード</ins></a> &nbsp;·&nbsp; <a href="#インストール"><ins>Homebrew でインストール →</ins></a></h3>

<p align="center">
  <img src="assets/demo.gif" alt="Glint で本を開いて読む様子" width="100%">
</p>

アカウント不要、テレメトリなし、Electron なし。

## 主な機能

- **本棚** — PDF と EPUB を追加してコレクションに分け、前回の続きから読めます。
- **表示** — 単ページと見開き、ズーム、ダークモード、6 色のテーマ。
- **検索** — `⌘F` で本の中や本棚全体を検索できます。
- **ハイライト** — 4 色のハイライトとメモ、ページのブックマーク。
- **読み上げ** — ページを読み上げ、自動でめくります。
- **MCP サーバー** — AI エージェントが本棚を読み取り専用で読めます。

## インストール

macOS 13 以降で動きます。

```bash
brew install --cask ktsu2i/tap/glint
```

[Releases](https://github.com/ktsu2i/glint/releases) から zip をダウンロードすることもできます。アップデートは Glint が自動で行います。

> [!NOTE]
> Glint はまだ公証（notarization）を受けていないため、初回起動が macOS にブロックされます。**システム設定 > プライバシーとセキュリティ** で **このまま開く** を押すか、`xattr -dr com.apple.quarantine /Applications/Glint.app` を実行してください。

## MCP サーバー

AI エージェントに、コマンド `/Applications/Glint.app/Contents/MacOS/Glint`、引数 `mcp` の stdio [MCP](https://modelcontextprotocol.io) サーバーとして登録します。**Glint > Settings… > AI** に、Claude Code、Claude Desktop、Codex 向けの設定がコピーできる形で表示されます。

サーバーは読むだけです。本とコレクション、今読んでいるページ、検索、ページや章、ハイライト、メモ、ブックマークを読めます。Glint を起動しておく必要はありませんが、本を追加したときやアップデートしたあとは、本文を索引するために一度 Glint を開いてください。

## プライバシー

データはすべて Mac の中に保存されます。通信はアップデートの確認だけで、本の情報は送りません。MCP で AI エージェントが読んだ本文は、そのエージェントの AI サービスに送られます。

## ライセンス

[MIT](LICENSE)。同梱しているサードパーティ製ソフトウェアのライセンスは `Glint.app/Contents/Resources/ThirdPartyLicenses.txt` にあります。
