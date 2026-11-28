package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

var ErrInvalidPageLayout = errors.New("page layout must be single or spread for a pdf or epub book")

type PageLayout string

const (
	PageLayoutSingle PageLayout = "single"
	PageLayoutSpread PageLayout = "spread"
)

type BookFormat string

const (
	BookFormatPDF  BookFormat = "pdf"
	BookFormatEPUB BookFormat = "epub"
)

// PageLayoutDefaults holds the layout each book format opens in until the
// reader switches a book to another one.
type PageLayoutDefaults struct {
	PDF  PageLayout
	EPUB PageLayout
}

type pageLayoutDefault struct {
	key      string
	fallback PageLayout
}

var pageLayoutDefaults = map[BookFormat]pageLayoutDefault{
	BookFormatPDF: {key: "reader.pdfDefaultLayout", fallback: PageLayoutSingle},
	// The key predates per-book layouts, when it held the layout of every EPUB.
	BookFormatEPUB: {key: "reader.epubLayout", fallback: PageLayoutSpread},
}

func (layout PageLayout) Valid() bool {
	return layout == PageLayoutSingle || layout == PageLayoutSpread
}

func (manager *Manager) GetPageLayoutDefaults(ctx context.Context) (PageLayoutDefaults, error) {
	pdf, err := manager.defaultPageLayout(ctx, BookFormatPDF)
	if err != nil {
		return PageLayoutDefaults{}, err
	}
	epub, err := manager.defaultPageLayout(ctx, BookFormatEPUB)
	if err != nil {
		return PageLayoutDefaults{}, err
	}
	return PageLayoutDefaults{PDF: pdf, EPUB: epub}, nil
}

// SaveDefaultPageLayout saves the default layout of one book format and brings
// every book of that format back to it, overriding layouts switched per book.
func (manager *Manager) SaveDefaultPageLayout(ctx context.Context, format BookFormat, layout PageLayout) (PageLayoutDefaults, error) {
	entry, ok := pageLayoutDefaults[format]
	if !ok || !layout.Valid() {
		return PageLayoutDefaults{}, ErrInvalidPageLayout
	}
	if err := manager.store.SaveSettingResettingPageLayouts(ctx, entry.key, string(layout), string(format)); err != nil {
		return PageLayoutDefaults{}, err
	}
	return manager.GetPageLayoutDefaults(ctx)
}

func (manager *Manager) defaultPageLayout(ctx context.Context, format BookFormat) (PageLayout, error) {
	entry := pageLayoutDefaults[format]
	value, err := manager.store.Setting(ctx, entry.key)
	if err != nil {
		return "", err
	}
	if strings.TrimSpace(value) == "" {
		return entry.fallback, nil
	}
	layout := PageLayout(value)
	if !layout.Valid() {
		return "", fmt.Errorf("invalid saved %s page layout %q", format, value)
	}
	return layout, nil
}
