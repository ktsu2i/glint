package settings

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPDFSettingsDefaultToSinglePage(t *testing.T) {
	manager, _ := newTestManager()

	settings, err := manager.GetPDF(t.Context())

	require.NoError(t, err)
	assert.Equal(t, PDFLayoutSingle, settings.DefaultLayout)
}

func TestPDFSettingsPersistDefaultLayout(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SavePDF(t.Context(), PDFSettings{DefaultLayout: PDFLayoutSpread})

	require.NoError(t, err)
	assert.Equal(t, PDFLayoutSpread, saved.DefaultLayout)
	assert.Equal(t, "spread", store.values[pdfDefaultLayoutSettingKey])
	assert.Equal(t, 1, store.pageLayoutResets, "saving the default resets the layout of every book")
	loaded, err := manager.GetPDF(t.Context())
	require.NoError(t, err)
	assert.Equal(t, PDFLayoutSpread, loaded.DefaultLayout)
}

func TestPDFSettingsRejectUnknownLayout(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SavePDF(t.Context(), PDFSettings{DefaultLayout: "scroll"})
	assert.ErrorIs(t, err, ErrInvalidPDFLayout)
	assert.Empty(t, store.values)
	assert.Zero(t, store.pageLayoutResets)

	store.values[pdfDefaultLayoutSettingKey] = "scroll"
	_, err = manager.GetPDF(t.Context())
	assert.ErrorContains(t, err, "invalid saved PDF layout")
}
