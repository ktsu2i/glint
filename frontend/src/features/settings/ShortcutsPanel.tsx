import { PlusIcon, XIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { TranslationKey } from "../../shared/i18n/locales/en";
import {
  scopeOf,
  shortcutActions,
  type ShortcutAction,
  type ShortcutScope,
} from "../../shared/shortcuts/keymap";
import { formatShortcut } from "../../shared/shortcuts/shortcuts";
import { SettingsError, SettingsRow, SettingsSection } from "./controls";
import { maxShortcutsPerAction, useShortcutEditor } from "./useShortcutEditor";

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
      {sections.map(({ scope, title }) => (
        <SettingsSection key={scope} title={t(title)}>
          {shortcutActions
            .filter((action) => scopeOf(action) === scope)
            .map((action) => {
              const label = t(actionLabels[action]);
              const keys = keymap[action];
              const isRecording = recording === action;
              return (
                <SettingsRow key={action} label={label}>
                  <div className="settings-shortcut-keys" role="group" aria-label={label}>
                    {keys.length === 0 && !isRecording && (
                      <span className="settings-shortcut-none">{t("shortcuts.none")}</span>
                    )}
                    {keys.map((shortcut) => (
                      <span key={shortcut} className="settings-shortcut-key">
                        <kbd>{formatShortcut(shortcut)}</kbd>
                        <button
                          type="button"
                          aria-label={t("shortcuts.remove", {
                            shortcut: formatShortcut(shortcut),
                            action: label,
                          })}
                          disabled={editor.busy}
                          onClick={() => editor.remove(action, shortcut)}
                        >
                          <XIcon size={10} weight="bold" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    {(isRecording || keys.length < maxShortcutsPerAction) && (
                      <button
                        type="button"
                        className="settings-shortcut-add"
                        aria-label={
                          isRecording
                            ? t("shortcuts.cancel")
                            : t("shortcuts.add", { action: label })
                        }
                        aria-pressed={isRecording}
                        disabled={editor.busy}
                        onClick={() => editor.record(isRecording ? null : action)}
                      >
                        {isRecording ? (
                          t("shortcuts.press")
                        ) : (
                          <PlusIcon size={11} weight="bold" aria-hidden="true" />
                        )}
                      </button>
                    )}
                    {editor.isCustomized(action) && (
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
