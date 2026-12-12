<h1 align="center">
  <img src="assets/logo.png" alt="Glint logo" width="128">
  <br>Glint
</h1>

<p align="center">
  <a href="https://github.com/ktsu2i/glint/releases/latest"><img src="https://img.shields.io/github/v/release/ktsu2i/glint?style=flat&label=release" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/macOS-13%2B-lightgrey?style=flat&logo=apple" alt="macOS 13 or later">
</p>

<p align="center">
  <sub><strong>English</strong> · <a href="README.ja.md">日本語</a></sub>
</p>

<h2 align="center">A minimal ebook reader, with your AI reading along.</h2>

<p align="center">
  Open source. Keep PDFs and EPUBs on a local shelf on your Mac. A built-in MCP server lets AI search and read them.
</p>

<h3 align="center"><a href="https://github.com/ktsu2i/glint/releases/latest"><ins>Download Glint</ins></a> &nbsp;·&nbsp; <a href="#install"><ins>Install with Homebrew →</ins></a></h3>

<p align="center">
  <img src="assets/demo.gif" alt="Opening and reading a book in Glint" width="100%">
</p>

No account, no telemetry, no Electron.

## Features

- **Library** — Add PDFs and EPUBs, group them into collections, and pick up where you left off.
- **Reading** — Single pages or spreads, zoom, dark mode, and six color themes.
- **Search** — Search a book or your whole library with `⌘F`.
- **Highlights** — Highlight in four colors, add notes, and bookmark pages.
- **Read aloud** — Listen to the page as it turns by itself.
- **MCP server** — Let AI agents read your library, read-only.

## Install

On macOS 13 or later:

```bash
brew install --cask ktsu2i/tap/glint
```

Or download the zip from [Releases](https://github.com/ktsu2i/glint/releases). Glint updates itself.

> [!NOTE]
> Glint is not notarized yet, so macOS blocks the first launch. Click **Open Anyway** in **System Settings > Privacy & Security**, or run `xattr -dr com.apple.quarantine /Applications/Glint.app`.

## MCP server

Add Glint to your AI agent as a stdio [MCP](https://modelcontextprotocol.io) server with the command `/Applications/Glint.app/Contents/MacOS/Glint` and the argument `mcp`. **Glint > Settings… > AI** shows ready-to-copy settings for Claude Code, Claude Desktop, and Codex.

The server only reads: books and collections, the page you are on, search, pages and chapters, and your highlights, notes, and bookmarks. Glint does not need to be running, but open it once after adding books or updating so the text is indexed.

## Privacy

Everything stays on your Mac. The only network request is the update check, which sends nothing about your books. Text an AI agent reads through MCP goes to that agent's AI service.

## License

[MIT](LICENSE). Licenses of bundled third-party software are in `Glint.app/Contents/Resources/ThirdPartyLicenses.txt`.
