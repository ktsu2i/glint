package settings

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPageLayoutDefaults(t *testing.T) {
	manager, _ := newTestManager()

	defaults, err := manager.GetPageLayoutDefaults(t.Context())

	require.NoError(t, err)
	assert.Equal(t, PageLayoutDefaults{PDF: PageLayoutSingle, EPUB: PageLayoutSpread}, defaults)
}

func TestSaveDefaultPageLayoutResetsBooksOfThatFormat(t *testing.T) {
	manager, store := newTestManager()

	saved, err := manager.SaveDefaultPageLayout(t.Context(), BookFormatPDF, PageLayoutSpread)
	require.NoError(t, err)
	assert.Equal(t, PageLayoutDefaults{PDF: PageLayoutSpread, EPUB: PageLayoutSpread}, saved)
	assert.Equal(t, "spread", store.values["reader.pdfDefaultLayout"])

	saved, err = manager.SaveDefaultPageLayout(t.Context(), BookFormatEPUB, PageLayoutSingle)
	require.NoError(t, err)
	assert.Equal(t, PageLayoutDefaults{PDF: PageLayoutSpread, EPUB: PageLayoutSingle}, saved)
	assert.Equal(t, "single", store.values["reader.epubLayout"])

	assert.Equal(t, []string{"pdf", "epub"}, store.pageLayoutResets)
	loaded, err := manager.GetPageLayoutDefaults(t.Context())
	require.NoError(t, err)
	assert.Equal(t, saved, loaded)
}

func TestSaveDefaultPageLayoutRejectsUnknownValues(t *testing.T) {
	manager, store := newTestManager()

	_, err := manager.SaveDefaultPageLayout(t.Context(), BookFormatPDF, "scroll")
	assert.ErrorIs(t, err, ErrInvalidPageLayout)
	_, err = manager.SaveDefaultPageLayout(t.Context(), "mobi", PageLayoutSingle)
	assert.ErrorIs(t, err, ErrInvalidPageLayout)
	assert.Empty(t, store.values)
	assert.Empty(t, store.pageLayoutResets)

	store.values["reader.epubLayout"] = "triple"
	_, err = manager.GetPageLayoutDefaults(t.Context())
	assert.ErrorContains(t, err, "invalid saved epub page layout")
}
