package settings_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/ktsu2i/glint/internal/settings"
)

type memorySettingStore struct {
	values           map[string]string
	pageLayoutResets int
	err              error
	// readErrs fails reading only the keys it holds.
	readErrs map[string]error
	// writeErrs fails saving only the keys it holds.
	writeErrs map[string]error
}

func (store *memorySettingStore) Setting(_ context.Context, key string) (string, error) {
	if err := store.readErrs[key]; err != nil {
		return "", err
	}
	return store.values[key], store.err
}

func (store *memorySettingStore) SaveSetting(_ context.Context, key, value string) error {
	if store.err != nil {
		return store.err
	}
	if err := store.writeErrs[key]; err != nil {
		return err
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
	_, err = manager.SaveAppearance(ctx, settings.SaveAppearanceSettingsRequest{Theme: settings.ThemeDark})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetAccent(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveAccent(ctx, settings.SaveAccentSettingsRequest{Accent: settings.AccentViolet})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetIcon(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveIcon(ctx, settings.SaveIconSettingsRequest{Icon: "coral"})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetLanguage(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveLanguage(ctx, settings.SaveLanguageSettingsRequest{Language: settings.LanguageJapanese})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetLibrary(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveLibrary(ctx, settings.LibrarySettings{SortOrder: settings.LibrarySortTitle})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetPageLayout(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SavePageLayout(ctx, settings.PageLayoutSettings{DefaultLayout: settings.PageLayoutSpread})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetReader(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveReader(ctx, settings.ReaderSettings{
		EPUBFontScale:  settings.DefaultEPUBFontScale,
		EPUBFont:       settings.EPUBFontOriginal,
		EPUBLineHeight: settings.EPUBSpacingNormal,
		EPUBMargin:     settings.EPUBSpacingNormal,
	})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveReaderBars(ctx, settings.ReaderBarsSettings{ShowOnOpen: false})
	assert.ErrorIs(t, err, store.err)
	_, err = manager.GetShortcuts(ctx)
	assert.ErrorIs(t, err, store.err)
	_, err = manager.SaveShortcuts(ctx, settings.ShortcutSettings{})
	assert.ErrorIs(t, err, store.err)
	_, found, err := manager.GetMainWindowState(ctx)
	assert.ErrorIs(t, err, store.err)
	assert.False(t, found)
}

func newTestManager() (*settings.Manager, *memorySettingStore) {
	store := &memorySettingStore{values: map[string]string{}}
	return settings.NewManager(store), store
}
