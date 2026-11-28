package settings

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
)

type memorySettingStore struct {
	values           map[string]string
	pageLayoutResets int
	err              error
}

func (store *memorySettingStore) Setting(_ context.Context, key string) (string, error) {
	return store.values[key], store.err
}

func (store *memorySettingStore) SaveSetting(_ context.Context, key, value string) error {
	if store.err != nil {
		return store.err
	}
	store.values[key] = value
	return nil
}

func (store *memorySettingStore) SaveSettingResettingPageLayouts(_ context.Context, key, value string) error {
	if store.err != nil {
		return store.err
	}
	store.values[key] = value
	store.pageLayoutResets++
	return nil
}

func TestSettingsPropagateStoreErrors(t *testing.T) {
	manager, store := newTestManager()
	store.err = errors.New("settings storage unavailable")
	ctx := t.Context()

	_, err := manager.GetAppearance(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveAppearance(ctx, SaveAppearanceSettingsRequest{Theme: ThemeDark})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetLanguage(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveLanguage(ctx, SaveLanguageSettingsRequest{Language: LanguageJapanese})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetLibrary(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveLibrary(ctx, LibrarySettings{SortOrder: LibrarySortTitle})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetPageLayout(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SavePageLayout(ctx, PageLayoutSettings{DefaultLayout: PageLayoutSpread})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetReader(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveReader(ctx, ReaderSettings{EPUBFontScale: DefaultEPUBFontScale})
	assert.ErrorIs(t, err, store.err)
	_, found, err := manager.GetMainWindowState(ctx)
	assert.ErrorIs(t, err, store.err)
	assert.False(t, found)
}

func newTestManager() (*Manager, *memorySettingStore) {
	store := &memorySettingStore{values: map[string]string{}}
	return NewManager(store), store
}
