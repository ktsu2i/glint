import { useCallback, useState, type ReactNode } from "react";
import {
  BookmarkSimpleIcon,
  BookmarksSimpleIcon,
  CaretLeftIcon,
  HighlighterIcon,
  ListBulletsIcon,
  MagnifyingGlassIcon,
  SpeakerHighIcon,
} from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { ToolButton } from "../../../shared/components/ToolButton";
import { shortcutHint, type ShortcutAction } from "../../../shared/shortcuts/keymap";
import { useKeymap } from "../../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../../shared/shortcuts/useShortcutHints";

export type ReaderPanel = "toc" | "search" | "bookmarks" | "highlights";

/** The shortcut actions that open or close a panel. */
export const panelActions = [
  "reader.toc",
  "reader.search",
  "reader.bookmarks",
  "reader.highlights",
] as const satisfies readonly ShortcutAction[];

type PanelAction = (typeof panelActions)[number];

/** The panel each panel action opens or closes. */
export const panelShortcuts: Record<PanelAction, ReaderPanel> = {
  "reader.toc": "toc",
  "reader.search": "search",
  "reader.bookmarks": "bookmarks",
  "reader.highlights": "highlights",
};

export function isPanelAction(action: ShortcutAction): action is PanelAction {
  return Object.hasOwn(panelShortcuts, action);
}

/** The shortcut actions that press a button on the right of the top bar. */
export const topBarActions = [
  "reader.bookmarkPage",
  "reader.readAloud",
  "reader.viewMenu",
] as const satisfies readonly ShortcutAction[];

type TopBarAction = (typeof topBarActions)[number];

const topBarActionSet: ReadonlySet<ShortcutAction> = new Set(topBarActions);

export function isTopBarAction(action: ShortcutAction): action is TopBarAction {
  return topBarActionSet.has(action);
}

/** The top bar's buttons on the right, which their shortcut actions also press. */
export type TopBarButtons = Pick<
  ReaderTopBarProps,
  "ready" | "readAloud" | "bookmark" | "viewMenu"
>;

/** Presses the button the action stands for, unless the button is disabled. */
export function pressTopBarButton(action: TopBarAction, buttons: TopBarButtons) {
  const { ready, readAloud, bookmark, viewMenu } = buttons;
  if (action === "reader.viewMenu") {
    viewMenu.onToggle();
  } else if (action === "reader.readAloud") {
    if (ready && readAloud.supported) {
      readAloud.onToggle();
    }
  } else if (ready && !bookmark.disabled) {
    bookmark.onToggle();
  }
}

export function useReaderPanel() {
  const [openPanel, setOpenPanel] = useState<ReaderPanel | null>(null);
  const togglePanel = useCallback((panel: ReaderPanel) => {
    setOpenPanel((current) => (current === panel ? null : panel));
  }, []);
  return { openPanel, setOpenPanel, togglePanel };
}

type ReaderTopBarProps = {
  ready: boolean;
  title: string;
  subtitle: ReactNode;
  openPanel: ReaderPanel | null;
  onTogglePanel: (panel: ReaderPanel) => void;
  readAloud: { supported: boolean; active: boolean; onToggle: () => void };
  bookmark: { label: string; active: boolean; disabled: boolean; onToggle: () => void };
  viewMenu: { open: boolean; icon: ReactNode; onToggle: () => void };
  onHoverChange: (hovered: boolean) => void;
  onFocusChange: (focused: boolean) => void;
  onBack: (() => void) | undefined;
};

export function ReaderTopBar({
  ready,
  title,
  subtitle,
  openPanel,
  onTogglePanel,
  readAloud,
  bookmark,
  viewMenu,
  onHoverChange,
  onFocusChange,
  onBack,
}: ReaderTopBarProps) {
  const { t } = useTranslation();
  const keymap = useKeymap();
  const showHints = useShortcutHintsShown();
  const panelButtons = [
    {
      panel: "toc",
      action: "reader.toc",
      open: t("reader.openToc"),
      close: t("reader.closeToc"),
      icon: <ListBulletsIcon size={17} weight="regular" />,
    },
    {
      panel: "search",
      action: "reader.search",
      open: t("reader.openSearch"),
      close: t("reader.closeSearch"),
      icon: <MagnifyingGlassIcon size={17} weight="regular" />,
    },
    {
      panel: "bookmarks",
      action: "reader.bookmarks",
      open: t("reader.openBookmarks"),
      close: t("reader.closeBookmarks"),
      icon: <BookmarksSimpleIcon size={17} weight="regular" />,
    },
    {
      panel: "highlights",
      action: "reader.highlights",
      open: t("reader.openHighlights"),
      close: t("reader.closeHighlights"),
      icon: <HighlighterIcon size={17} weight="regular" />,
    },
  ] as const;

  return (
    <header
      className="reader-topbar glass"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onFocus={() => onFocusChange(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          onFocusChange(false);
        }
      }}
    >
      <div className="reader-topbar-start">
        {onBack && (
          <button type="button" className="glass-button reader-back" onClick={onBack}>
            <CaretLeftIcon size={15} weight="bold" aria-hidden="true" />
            {t("reader.backToLibrary")}
          </button>
        )}
        <span className="reader-topbar-separator" aria-hidden="true" />
        {panelButtons.map(({ panel, action, open, close, icon }) => (
          <ToolButton
            key={panel}
            label={openPanel === panel ? close : open}
            shortcut={shortcutHint(keymap, action)}
            showShortcut={showHints}
            className={openPanel === panel ? "is-active" : ""}
            onClick={() => onTogglePanel(panel)}
            disabled={!ready}
          >
            {icon}
          </ToolButton>
        ))}
      </div>
      <div className="reader-title">
        <strong title={title}>{title}</strong>
        {subtitle !== null && <span>{subtitle}</span>}
      </div>
      <div className="reader-topbar-end">
        <ToolButton
          shortcut={shortcutHint(keymap, "reader.readAloud")}
          showShortcut={showHints}
          label={
            readAloud.supported
              ? readAloud.active
                ? t("reader.stopReadAloud")
                : t("reader.startReadAloud")
              : t("reader.readAloudUnsupported")
          }
          className={readAloud.active ? "is-active is-reading" : ""}
          disabled={!ready || !readAloud.supported}
          onClick={readAloud.onToggle}
        >
          <SpeakerHighIcon size={17} weight={readAloud.active ? "fill" : "regular"} />
        </ToolButton>
        <ToolButton
          label={bookmark.label}
          shortcut={shortcutHint(keymap, "reader.bookmarkPage")}
          showShortcut={showHints}
          className={
            bookmark.active ? "is-active reader-bookmark-toggle" : "reader-bookmark-toggle"
          }
          disabled={!ready || bookmark.disabled}
          onClick={bookmark.onToggle}
        >
          <BookmarkSimpleIcon size={17} weight={bookmark.active ? "fill" : "regular"} />
        </ToolButton>
        <ToolButton
          label={t("reader.view")}
          shortcut={shortcutHint(keymap, "reader.viewMenu")}
          showShortcut={showHints}
          className={viewMenu.open ? "is-active" : ""}
          expanded={viewMenu.open}
          onClick={viewMenu.onToggle}
        >
          {viewMenu.icon}
        </ToolButton>
      </div>
    </header>
  );
}
