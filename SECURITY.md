# Security policy

## Reporting a vulnerability

Please do not open a public issue for a suspected vulnerability.

Report it privately through [GitHub's private reporting form](https://github.com/ktsu2i/glint/security/advisories/new) (the **Security** tab, then **Report a vulnerability**). Include your Glint and macOS versions and the steps to reproduce. Do not attach copyrighted books; if the problem needs a crafted PDF or EPUB, attach a minimal file you made yourself.

## What is in scope

Glint opens PDF and EPUB files, which may come from anyone. Reports like these are in scope:

- Content in a book runs scripts, gets around the app's Content Security Policy, or reads files outside the book.
- Opening a book or using Glint sends anything about your books or files over the network. The only request Glint makes is the update check.
- The MCP server (`Glint mcp`) changes the library or reads anything other than the library. It is meant to be read-only.
- Updates can be tampered with or replaced.

When you connect an AI agent through MCP, the text it reads is sent to that agent's AI service. That is how MCP works, as the README describes, not a vulnerability by itself.
