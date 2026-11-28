package settings

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

const pdfDefaultLayoutSettingKey = "reader.pdfDefaultLayout"

var ErrInvalidPDFLayout = errors.New("PDF layout must be single or spread")

type PDFLayout string

const (
	PDFLayoutSingle PDFLayout = "single"
	PDFLayoutSpread PDFLayout = "spread"
)

// PDFSettings holds the layout a PDF opens in until the reader switches that
// book to another one. Saving it brings every book back to the default.
type PDFSettings struct {
	DefaultLayout PDFLayout
}

func (layout PDFLayout) Valid() bool {
	return layout == PDFLayoutSingle || layout == PDFLayoutSpread
}

func (manager *Manager) GetPDF(ctx context.Context) (PDFSettings, error) {
	value, err := manager.store.Setting(ctx, pdfDefaultLayoutSettingKey)
	if err != nil {
		return PDFSettings{}, err
	}
	if strings.TrimSpace(value) == "" {
		return PDFSettings{DefaultLayout: PDFLayoutSingle}, nil
	}
	layout := PDFLayout(value)
	if !layout.Valid() {
		return PDFSettings{}, fmt.Errorf("invalid saved PDF layout %q", value)
	}
	return PDFSettings{DefaultLayout: layout}, nil
}

func (manager *Manager) SavePDF(ctx context.Context, request PDFSettings) (PDFSettings, error) {
	if !request.DefaultLayout.Valid() {
		return PDFSettings{}, ErrInvalidPDFLayout
	}
	if err := manager.store.SaveSettingResettingPageLayouts(ctx, pdfDefaultLayoutSettingKey, string(request.DefaultLayout)); err != nil {
		return PDFSettings{}, err
	}
	return request, nil
}
