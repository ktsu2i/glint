# Test fixtures

`generated-reader.pdf` is a committable PDF for testing the PDF reader.
It has two sections, body text, a code block, page numbers, and an outline.
Page 1 has a web link (`https://example.com/glint`) over its second line of body text, and a link over its code line to the code line of page 3.

`generated-reader.epub` is a committable EPUB for testing the EPUB reader.
It has a cover, a table of contents (nav), and three chapters that span several pages.
Chapter 2 deliberately contains active content the reader must strip: a `<script>`, an `onclick` handler, and a `javascript:` link.
It also has a web link (`#web-link`, `https://example.com/glint`) that the reader opens in the default browser.
Chapter 1 has a footnote reference (`#note-ref`) to a footnote at its end (`#note-1`).

`generated-reader-drm.epub` is the same book with a `META-INF/encryption.xml` added. It is used to check that importing a DRM-protected EPUB is refused.

To regenerate them, run:

```bash
cd frontend
pnpm fixture:pdf
pnpm fixture:epub
```
