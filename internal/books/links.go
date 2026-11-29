package books

import (
	"errors"
	"net/url"
	"strings"
)

// ErrUnsupportedLink reports a link that Glint does not hand to another app.
var ErrUnsupportedLink = errors.New("only web and email links can be opened")

const maxLinkBytes = 8192

// ExternalLink checks a link found in a book and returns the URL to open
// outside Glint. Only http, https, and mailto links are allowed.
func ExternalLink(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > maxLinkBytes || strings.ContainsAny(raw, "\x00\r\n\t") {
		return "", ErrUnsupportedLink
	}
	link, err := url.Parse(raw)
	if err != nil {
		return "", ErrUnsupportedLink
	}
	switch strings.ToLower(link.Scheme) {
	case "http", "https":
		if link.Hostname() == "" || link.User != nil {
			return "", ErrUnsupportedLink
		}
	case "mailto":
		if link.Opaque == "" {
			return "", ErrUnsupportedLink
		}
	default:
		return "", ErrUnsupportedLink
	}
	return link.String(), nil
}
