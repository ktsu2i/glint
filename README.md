<h1 align="center">
  <img src="assets/logo.png" alt="Glint logo" width="128">
  <br>Glint
</h1>

<p align="center">
  <strong>A minimal ebook reader for macOS, with your AI agent reading along.</strong>
  <br>
  Keep PDFs and EPUBs on a local shelf. A built-in MCP server lets AI search and read them.
  <br>
  <br>
  <a href="#features">Features</a>
  ·
  <a href="#installation">Installation</a>
  ·
  <a href="https://github.com/ktsu2i/glint/releases/latest">Download</a>
</p>

<p align="center">
  <a href="https://github.com/ktsu2i/glint/releases/latest"><img src="https://img.shields.io/github/v/release/ktsu2i/glint?style=for-the-badge&label=Release" alt="Latest release"></a>
  <a href="https://github.com/ktsu2i/glint/actions/workflows/test.yaml"><img src="https://img.shields.io/github/actions/workflow/status/ktsu2i/glint/test.yaml?branch=main&style=for-the-badge&label=Test" alt="Test status"></a>
  <a href="https://github.com/ktsu2i/glint/actions/workflows/e2e.yaml"><img src="https://img.shields.io/github/actions/workflow/status/ktsu2i/glint/e2e.yaml?branch=main&style=for-the-badge&label=E2E" alt="E2E status"></a>
  <img src="https://img.shields.io/badge/platform-macOS%2013%2B-lightgrey?style=for-the-badge&logo=apple" alt="macOS 13 or later">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/ktsu2i/glint?style=for-the-badge&label=License" alt="MIT License"></a>
</p>

<p align="center"><strong>English</strong> | <a href="README.ja.md">日本語</a></p>

<p align="center">
  <img src="assets/demo.gif" alt="Opening and reading a book in Glint" width="100%">
</p>

## Features

- **Local library** — Add PDFs and EPUBs, several at once if you like, group them into collections by dragging, and pick up where you left off.
- **Comfortable reading** — Single pages or two-page spreads, left or right binding, zoom, light / dark mode, six color themes, and a gallery of app icons.
- **Full-text search** — Search inside a book or across your whole library with `⌘F`.
- **Highlights and bookmarks** — Highlight text in four colors, add notes to highlights, and bookmark pages to come back to.
- **Read aloud** — Have the page read to you, turning pages automatically.
- **MCP server** — Let AI agents such as Claude read your library, read-only.
- **English and Japanese UI**

## Installation

Glint requires macOS 13 or later.

```bash
brew install --cask ktsu2i/tap/glint
```

Or download the zip from [GitHub Releases](https://github.com/ktsu2i/glint/releases).

> [!NOTE]
> Glint is not notarized by Apple yet, so macOS blocks the first launch. Open **System Settings > Privacy & Security** and click **Open Anyway**, or run:
>
> ```bash
> xattr -dr com.apple.quarantine /Applications/Glint.app
> ```

## Updating

Glint checks for updates automatically and offers to install new versions. You can also choose **Glint > Check for Updates…** from the menu bar, or run `brew upgrade --cask glint`.

## MCP server

Glint includes an [MCP](https://modelcontextprotocol.io) server, so AI agents such as Claude Code, Claude Desktop, and Codex can read your library while you talk about a book. It is read-only: it can list books and collections (narrowed by collection, reading status, or format), see the page you are reading, search text, read pages or chapters, and see your highlights, notes, and bookmarks, but it never changes anything. Glint does not need to be running.

Add Glint to your AI agent as a stdio MCP server, with the command `/Applications/Glint.app/Contents/MacOS/Glint` and the argument `mcp`. How to add a server differs by agent, so see your agent's documentation. **Glint > Settings… > AI** shows ready-to-copy settings for Claude Code, Claude Desktop, and Codex that match where your copy of Glint is. To stop an agent from reading your library, remove Glint from that agent's settings.

Text becomes available once Glint has indexed a book, so open new books in Glint first. If Glint was just updated, open it once before using the MCP server.

## Privacy

Your books, reading positions, highlights, and bookmarks are stored only on your Mac. The only network request Glint makes is the update check, which sends nothing about your books. If you connect an AI agent through MCP, the text it reads is sent to that agent's AI service.

## License

Glint is released under the [MIT License](LICENSE). The licenses of the third-party software bundled with the app are in `Glint.app/Contents/Resources/ThirdPartyLicenses.txt`.
