package books_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/ktsu2i/glint/internal/books"
)

func TestExternalLinkAcceptsWebAndEmailLinks(t *testing.T) {
	t.Parallel()
	for raw, want := range map[string]string{
		"https://example.com/docs?q=1#top": "https://example.com/docs?q=1#top",
		"  http://example.com  ":           "http://example.com",
		"HTTPS://Example.com/path":         "https://Example.com/path",
		"mailto:reader@example.com":        "mailto:reader@example.com",
	} {
		got, err := books.ExternalLink(raw)
		require.NoError(t, err, raw)
		assert.Equal(t, want, got, raw)
	}
}

func TestExternalLinkAcceptsTheLongestLink(t *testing.T) {
	t.Parallel()
	prefix := "https://example.com/"
	raw := prefix + strings.Repeat("a", books.MaxLinkBytes-len(prefix))
	got, err := books.ExternalLink(raw)
	require.NoError(t, err)
	assert.Equal(t, raw, got)
	_, err = books.ExternalLink(raw + "a")
	assert.ErrorIs(t, err, books.ErrUnsupportedLink)
}

func TestExternalLinkRejectsOtherLinks(t *testing.T) {
	t.Parallel()
	for _, raw := range []string{
		"",
		"   ",
		"javascript:alert(1)",
		"file:///etc/passwd",
		"blob:https://example.com/abc",
		"data:text/html,hi",
		"ftp://example.com/file",
		"x-apple.systempreferences:com.apple.preference",
		"chapter2.xhtml#section",
		"/book/token",
		"https://",
		"https:///path",
		"https://user:secret@example.com",
		"mailto:",
		"https://example.com/\nnext",
		"https://example.com/%zz",
		"https://example.com/" + strings.Repeat("a", 8192),
	} {
		_, err := books.ExternalLink(raw)
		assert.ErrorIs(t, err, books.ErrUnsupportedLink, raw)
	}
}
