<h1 align="center">
  <img src="assets/logo.png" alt="Glint logo" width="128">
  <br>Glint
</h1>

<p align="center">
  <strong>AI エージェントと一緒に読める、macOS 向けのミニマルな電子書籍リーダー</strong>
  <br>
  PDF と EPUB を手元の本棚に。MCP サーバーを内蔵していて、AI が本を検索して読めます。
  <br>
  <br>
  <a href="#主な機能">主な機能</a>
  ·
  <a href="#インストール">インストール</a>
  ·
  <a href="https://github.com/ktsu2i/glint/releases/latest">ダウンロード</a>
</p>

<p align="center">
  <a href="https://github.com/ktsu2i/glint/releases/latest"><img src="https://img.shields.io/github/v/release/ktsu2i/glint?style=for-the-badge&label=Release" alt="Latest release"></a>
  <a href="https://github.com/ktsu2i/glint/actions/workflows/test.yaml"><img src="https://img.shields.io/github/actions/workflow/status/ktsu2i/glint/test.yaml?branch=main&style=for-the-badge&label=Test" alt="Test status"></a>
  <a href="https://github.com/ktsu2i/glint/actions/workflows/e2e.yaml"><img src="https://img.shields.io/github/actions/workflow/status/ktsu2i/glint/e2e.yaml?branch=main&style=for-the-badge&label=E2E" alt="E2E status"></a>
  <img src="https://img.shields.io/badge/platform-macOS%2013%2B-lightgrey?style=for-the-badge&logo=apple" alt="macOS 13 or later">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/ktsu2i/glint?style=for-the-badge&label=License" alt="MIT License"></a>
</p>

<p align="center"><a href="README.md">English</a> | <strong>日本語</strong></p>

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
