package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

const defaultPageLayoutSettingKey = "reader.pageLayout"

var ErrInvalidPageLayout = errors.New("page layout must be single or spread")

type PageLayout string

const (
	PageLayoutSingle PageLayout = "single"
	PageLayoutSpread PageLayout = "spread"
)

// PageLayoutSettings holds the layout every book opens in until the reader
// switches that book to another one.
type PageLayoutSettings struct {
	DefaultLayout PageLayout
}

func (layout PageLayout) Valid() bool {
	return layout == PageLayoutSingle || layout == PageLayoutSpread
}

func (manager *Manager) GetPageLayout(ctx context.Context) (PageLayoutSettings, error) {
	value, err := manager.store.Setting(ctx, defaultPageLayoutSettingKey)
	if err != nil {
		return PageLayoutSettings{}, err
	}
	if strings.TrimSpace(value) == "" {
		return PageLayoutSettings{DefaultLayout: PageLayoutSingle}, nil
	}
	layout := PageLayout(value)
	if !layout.Valid() {
		return PageLayoutSettings{}, fmt.Errorf("invalid saved page layout %q", value)
	}
	return PageLayoutSettings{DefaultLayout: layout}, nil
}

// SavePageLayout saves the default layout and brings every book back to it,
// overriding layouts switched per book.
func (manager *Manager) SavePageLayout(ctx context.Context, request PageLayoutSettings) (PageLayoutSettings, error) {
	if !request.DefaultLayout.Valid() {
		return PageLayoutSettings{}, ErrInvalidPageLayout
	}
	if err := manager.store.SaveSettingResettingPageLayouts(ctx, defaultPageLayoutSettingKey, string(request.DefaultLayout)); err != nil {
		return PageLayoutSettings{}, err
	}
	return request, nil
}
