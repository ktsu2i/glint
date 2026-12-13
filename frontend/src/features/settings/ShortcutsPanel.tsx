import { XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { shortcutHintsStore } from "../../shared/api/settingStores";
import { saveShortcutHintsShown } from "../../shared/api/settings";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import {
  scopeOf,
  shortcutActions,
  type ShortcutAction,
  type ShortcutScope,
} from "../../shared/shortcuts/keymap";
import { formatShortcut } from "../../shared/shortcuts/shortcuts";
import { SettingsError, SettingsRow, SettingsSection, Toggle } from "./controls";
import { useSavedSetting } from "./useSavedSetting";
import { useShortcutEditor } from "./useShortcutEditor";

const actionLabels: Record<ShortcutAction, TranslationKey> = {
  "library.search": "shortcuts.librarySearch",
  "library.toggleSidebar": "shortcuts.toggleSidebar",
  "library.newCollection": "shortcuts.newCollection",
  "library.addBook": "shortcuts.addBook",
  "reader.nextPage": "shortcuts.nextPage",
  "reader.previousPage": "shortcuts.previousPage",
  "reader.pageLeft": "shortcuts.pageLeft",
  "reader.pageRight": "shortcuts.pageRight",
  "reader.search": "shortcuts.bookSearch",
  "reader.toc": "shortcuts.toc",
  "reader.bookmarks": "shortcuts.bookmarks",
  "reader.highlights": "shortcuts.highlights",
  "reader.bookmarkPage": "shortcuts.bookmarkPage",
  "reader.readAloud": "shortcuts.readAloud",
  "reader.viewMenu": "shortcuts.viewMenu",
  "reader.back": "shortcuts.back",
  "reader.forward": "shortcuts.forward",
  "reader.zoomIn": "shortcuts.zoomIn",
  "reader.zoomOut": "shortcuts.zoomOut",
  "reader.fitPage": "shortcuts.fitPage",
  "reader.fitWidth": "shortcuts.fitWidth",
  "reader.saveNote": "shortcuts.saveNote",
};

const sections: Array<{ scope: ShortcutScope; title: TranslationKey }> = [
  { scope: "library", title: "shortcuts.library" },
  { scope: "reader", title: "shortcuts.reader" },
];

export function ShortcutsPanel() {
  const { t } = useTranslation();
  const editor = useShortcutEditor();
  const { keymap, recording, refusal } = editor;
  const hints = useSavedSetting({
    store: shortcutHintsStore,
    save: saveShortcutHintsShown,
    loadError: "error.loadShortcuts",
    saveError: "error.saveShortcuts",
  });

  const refusalMessage =
    refusal === null
      ? ""
      : refusal.kind === "reserved"
        ? t("shortcuts.reserved", { shortcut: formatShortcut(refusal.shortcut) })
        : t("shortcuts.taken", {
            shortcut: formatShortcut(refusal.shortcut),
            action: t(actionLabels[refusal.by]),
          });

  return (
    <>
      <SettingsSection title={t("shortcuts.display")}>
        <SettingsRow label={t("shortcuts.showHints")}>
          <Toggle
            label={t("shortcuts.showHints")}
            checked={hints.value}
            disabled={hints.busy}
            onChange={(next) => void hints.change(next)}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsError message={hints.error} />
      {sections.map(({ scope, title }) => (
        <SettingsSection key={scope} title={t(title)}>
          {shortcutActions
            .filter((action) => scopeOf(action) === scope)
            .map((action) => {
              const label = t(actionLabels[action]);
              const shortcut = keymap[action];
              const isRecording = recording === action;
              const customized = editor.isCustomized(action);
              return (
                <SettingsRow key={action} label={label}>
                  <div className="settings-shortcut-keys" role="group" aria-label={label}>
                    {customized && (
                      <button
                        type="button"
                        className="settings-shortcut-reset"
                        aria-label={t("shortcuts.resetAction", { action: label })}
                        disabled={editor.busy}
                        onClick={() => editor.reset(action)}
                      >
                        {t("shortcuts.reset")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="settings-shortcut-key"
                      data-customized={customized || undefined}
                      aria-label={t("shortcuts.change", { action: label })}
                      aria-pressed={isRecording}
                      disabled={editor.busy}
                      onClick={() => editor.record(isRecording ? null : action)}
                    >
                      {isRecording ? (
                        t("shortcuts.press")
                      ) : shortcut === "" ? (
                        <span className="settings-shortcut-none">{t("shortcuts.none")}</span>
                      ) : (
                        <kbd>{formatShortcut(shortcut)}</kbd>
                      )}
                    </button>
                    {shortcut === "" || isRecording ? (
                      // Keeps the keys of every row lined up.
                      <span className="settings-shortcut-spacer" />
                    ) : (
                      <button
                        type="button"
                        className="settings-shortcut-clear"
                        aria-label={t("shortcuts.clear", { action: label })}
                        disabled={editor.busy}
                        onClick={() => editor.clear(action)}
                      >
                        <XIcon size={10} weight="bold" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </SettingsRow>
              );
            })}
        </SettingsSection>
      ))}
      <SettingsError message={refusalMessage || editor.error} />
      <div className="settings-shortcut-footer">
        <p className="settings-note">{t("shortcuts.note")}</p>
        <button
          type="button"
          className="settings-button"
          disabled={editor.busy || !editor.hasCustomized}
          onClick={editor.resetAll}
        >
          {t("shortcuts.resetAll")}
        </button>
      </div>
    </>
  );
}
