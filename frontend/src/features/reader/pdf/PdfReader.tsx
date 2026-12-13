import { use, useRef, useState } from "react";
import { BookOpenIcon, FileIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { saveBindingDirection, type BookHighlight, type HighlightColor } from "../api";
import type { BindingDirection, BookFile } from "../../../shared/api/books";
import { BookmarkList, HighlightList } from "../common/AnnotationLists";
import { BookSearchPanel } from "../common/BookSearchPanel";
import {
  floatingStyle,
  HighlightActionsToolbar,
  SelectionHighlightToolbar,
  type FloatingAnchor,
} from "../common/HighlightToolbars";
import { elementAnchor } from "../common/LinkPreview";
import { ReaderBottomBar } from "../common/ReaderBottomBar";
import { ReaderSheet } from "../common/ReaderSheet";
import {
  isPanelAction,
  panelActions,
  isTopBarAction,
  panelShortcuts,
  pressTopBarButton,
  ReaderTopBar,
  topBarActions,
  useReaderPanel,
  type TopBarButtons,
} from "../common/ReaderTopBar";
import { LayoutSection, ReaderViewMenu, ScaleSection } from "../common/ReaderViewMenu";
import { useReadAloud } from "../common/speech";
import { useBookSearch } from "../common/useBookSearch";
import { useJumpHistory } from "../common/useJumpHistory";
import { usePageLayout } from "../common/usePageLayout";
import type { ReaderPreferences } from "../common/readerPreferences";
import { useReaderChrome } from "../common/useReaderChrome";
import { openBookLink } from "../common/links";
import { useEventListener } from "../../../shared/lib/useEventListener";
import {
  actionForEvent,
  shortcutHint,
  type ShortcutAction,
} from "../../../shared/shortcuts/keymap";
import { useKeymap } from "../../../shared/shortcuts/useKeymap";
import { useShortcutHintsShown } from "../../../shared/shortcuts/useShortcutHints";
import { rectContainsPoint, selectionToPageSelections, type PageSelection } from "./highlights";
import { OutlineList } from "./OutlineList";
import { isEditableTarget } from "../../../shared/lib/editableTarget";
import { PdfLinkPreview } from "./PdfLinkPreview";
import { PdfPagePreview } from "./PdfPagePreview";
import { useLinkHover } from "./useLinkHover";
import { usePageInput } from "./usePageInput";
import { usePdfBookmarks, usePdfHighlights } from "./usePdfAnnotations";
import { usePdfDocument } from "./usePdfDocument";
import { usePdfLinks, type PdfDestination } from "./usePdfLinks";
import { usePdfOutline } from "./usePdfOutline";
import { usePdfPreviewCache } from "./usePdfPagePreview";
import { usePdfPageRender } from "./usePdfPageRender";
import { usePdfReadAloud } from "./usePdfReadAloud";
import { usePdfStage } from "./usePdfStage";
import "../common/reader.css";
import "./pdf.css";

const manualZoomStep = 0.1;

function sameLayout<T extends Record<string, unknown>>(a: T, b: T): boolean {
  return Object.keys(a).every((key) => Object.is(a[key], b[key]));
}

type PendingSelection = FloatingAnchor & { parts: PageSelection[] };
type ActiveHighlight = FloatingAnchor & { id: number };
/** A link to another page under the pointer, and the layout it was placed in. */
type HoveredLink = { destination: PdfDestination; anchor: FloatingAnchor | null; layout: unknown };

function bindingDirectionOf(book: BookFile): BindingDirection {
  return book.bindingDirection === "rtl" ? "rtl" : "ltr";
}

type PdfReaderProps = {
  book: BookFile;
  initialPage?: number;
  onPageChange: (pageNumber: number, pageCount: number) => void;
  onBack?: () => void;
  /** The reader settings, loaded when the book was opened. */
  preferences: Promise<ReaderPreferences>;
};

// The search comes first, as ⌘F also works from a text field.
const pdfActions = [
  ...panelActions,
  ...topBarActions,
  "reader.back",
  "reader.forward",
  "reader.zoomIn",
  "reader.zoomOut",
  "reader.fitPage",
  "reader.fitWidth",
  "reader.nextPage",
  "reader.previousPage",
  "reader.pageLeft",
  "reader.pageRight",
] as const satisfies readonly ShortcutAction[];

type PdfAction = (typeof pdfActions)[number];

export function PdfReader({
  book,
  initialPage = 1,
  onPageChange,
  onBack,
  preferences,
}: PdfReaderProps) {
  const { showBarsOnOpen, defaultLayout } = use(preferences);
  const { t } = useTranslation();
  const canvasLeftRef = useRef<HTMLCanvasElement>(null);
  const canvasRightRef = useRef<HTMLCanvasElement>(null);
  const textLayerLeftRef = useRef<HTMLDivElement>(null);
  const textLayerRightRef = useRef<HTMLDivElement>(null);
  const readerRef = useRef<HTMLElement>(null);

  const [pageNumber, setPageNumber] = useState(() => Math.max(1, initialPage));
  const { layout: savedViewMode, changeLayout: changeViewMode } = usePageLayout(
    book,
    defaultLayout,
  );
  const [bindingDirection, setBindingDirection] = useState<BindingDirection>(() =>
    bindingDirectionOf(book),
  );
  const { openPanel, setOpenPanel, togglePanel } = useReaderPanel();
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false);
  const chrome = useReaderChrome({
    panelOpen: openPanel !== null || isViewMenuOpen,
    showOnOpen: showBarsOnOpen,
  });
  const search = useBookSearch(book.id);
  const readAloud = useReadAloud();
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(null);
  const {
    shown: shownLink,
    enter: enterLink,
    keep: keepLinkPreview,
    leave: leaveLink,
    close: closeLinkPreview,
  } = useLinkHover<HoveredLink>();

  const { document, error, setError } = usePdfDocument(book, initialPage, {
    onLoaded: (_loaded, startPage) => setPageNumber(startPage),
  });
  const previewCache = usePdfPreviewCache();
  const history = useJumpHistory<number>({
    current: document ? pageNumber : null,
    same: (a, b) => a === b,
    go: setPageNumber,
  });

  const {
    stageRef,
    stageSize,
    zoomMode,
    setZoomMode,
    effectiveScale,
    setEffectiveScale,
    adjustZoom,
  } = usePdfStage({
    scrollResetKey: document ? pageNumber : null,
    onClick: (event, stage) => handleStageClick(event, stage),
    onMouseUp: (stage) => handleStageMouseUp(stage),
    onScroll: () => {
      setPendingSelection(null);
      setActiveHighlight(null);
    },
  });
  // A page as wide as the reader leaves no room beside it, so fit width shows one page at a time.
  const viewMode = zoomMode.kind === "fit-width" ? "single" : savedViewMode;

  const render = usePdfPageRender({
    document,
    pageNumber,
    viewMode,
    zoomMode,
    stageSize,
    canvases: [canvasLeftRef, canvasRightRef],
    textLayers: [textLayerLeftRef, textLayerRightRef],
    onDrawn: setEffectiveScale,
    onTextReady: (pageCount) => onPageChange(pageNumber, pageCount),
    onError: setError,
  });
  const { renderedPages } = render;
  const links = usePdfLinks(document, renderedPages);
  const outline = usePdfOutline(document, pageNumber);
  const bookmarks = usePdfBookmarks(book, document, pageNumber);
  const highlights = usePdfHighlights(book, document);
  usePdfReadAloud({
    readAloud,
    document,
    pageNumber,
    readableText: render.readableText,
    setPageNumber,
  });

  const numPages = document?.numPages ?? 0;

  /** Moves to a page by a jump rather than a page turn, so the history can return. */
  function jumpTo(target: number, group?: string) {
    const next = Math.min(numPages, Math.max(1, target));
    if (next === pageNumber) {
      return;
    }
    history.record(group);
    setPageNumber(next);
  }

  const {
    value: pageInputValue,
    setValue: setPageInputValue,
    editing: isEditingPage,
    inputRef: pageInputRef,
    start: startEditingPage,
    finish: finishEditingPage,
    cancel: cancelEditingPage,
  } = usePageInput(pageNumber, numPages, (page) => jumpTo(page));

  const layout = { bookId: book.id, pageNumber, viewMode, zoomMode, stageSize };
  const [placedLayout, setPlacedLayout] = useState(layout);
  if (!sameLayout(placedLayout, layout)) {
    setPlacedLayout(layout);
    setPendingSelection(null);
    setActiveHighlight(null);
  }
  // A preview placed before the pages moved points at a link no longer there.
  const hoveredLink = shownLink?.layout === placedLayout ? shownLink : null;
  const hoveredAnchor = hoveredLink?.anchor ?? null;

  useEventListener(globalThis.document, "selectionchange", () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setPendingSelection(null);
    }
  });

  const keymap = useKeymap();
  const { setChromeVisible } = chrome;

  const fitPageHint = shortcutHint(keymap, "reader.fitPage");
  const fitWidthHint = shortcutHint(keymap, "reader.fitWidth");
  const showHints = useShortcutHintsShown();

  function turnPage(forward: boolean, pageCount: number) {
    const step = viewMode === "spread" ? 2 : 1;
    setPageNumber((current) =>
      forward ? Math.min(pageCount, current + step) : Math.max(1, current - step),
    );
    setChromeVisible(false);
  }

  const topBarButtons: TopBarButtons = {
    ready: document !== null,
    readAloud: {
      supported: readAloud.supported,
      active: readAloud.active,
      onToggle: readAloud.toggle,
    },
    bookmark: {
      label: bookmarks.currentPageBookmarked
        ? t("reader.removePageBookmark", { page: pageNumber })
        : t("reader.savePageBookmark", { page: pageNumber }),
      active: bookmarks.currentPageBookmarked,
      disabled: bookmarks.busy,
      onToggle: () => void bookmarks.toggleCurrentPage(),
    },
    viewMenu: {
      open: isViewMenuOpen,
      icon:
        viewMode === "spread" ? (
          <BookOpenIcon size={17} weight="regular" />
        ) : (
          <FileIcon size={17} weight="regular" />
        ),
      onToggle: () => setIsViewMenuOpen((current) => !current),
    },
  };

  function runAction(action: PdfAction, pageCount: number) {
    if (isPanelAction(action)) {
      togglePanel(panelShortcuts[action]);
      return;
    }
    if (isTopBarAction(action)) {
      pressTopBarButton(action, topBarButtons);
      return;
    }
    const rtl = bindingDirection === "rtl";
    switch (action) {
      case "reader.back":
        history.goBack();
        break;
      case "reader.forward":
        history.goForward();
        break;
      case "reader.zoomIn":
      case "reader.zoomOut":
        adjustZoom(action === "reader.zoomIn" ? manualZoomStep : -manualZoomStep);
        break;
      case "reader.fitPage":
        setZoomMode({ kind: "fit-page" });
        break;
      case "reader.fitWidth":
        setZoomMode({ kind: "fit-width" });
        break;
      case "reader.nextPage":
      case "reader.previousPage":
      case "reader.pageLeft":
      case "reader.pageRight":
        // A right-to-left book goes forward to the left.
        turnPage(
          action === "reader.nextPage" || action === (rtl ? "reader.pageLeft" : "reader.pageRight"),
          pageCount,
        );
    }
  }

  useEventListener(window, "keydown", (event) => {
    if (!document) {
      return;
    }
    const action = actionForEvent(event, keymap, pdfActions);
    if (action) {
      // Also keeps the app menu from zooming the whole window instead.
      event.preventDefault();
      runAction(action, document.numPages);
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target)) {
      return;
    }
    if (event.key === "Escape") {
      if (hoveredAnchor) {
        closeLinkPreview();
      } else if (pendingSelection || activeHighlight) {
        setPendingSelection(null);
        setActiveHighlight(null);
        window.getSelection()?.removeAllRanges();
      } else if (openPanel || isViewMenuOpen) {
        setOpenPanel(null);
        setIsViewMenuOpen(false);
      } else {
        setChromeVisible((current) => !current);
      }
    }
  });

  function highlightAt(
    stage: HTMLElement,
    clientX: number,
    clientY: number,
  ): BookHighlight | undefined {
    for (const page of stage.querySelectorAll<HTMLElement>(".pdf-page[data-page]")) {
      const box = page.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) {
        continue;
      }
      const x = (clientX - box.left) / box.width;
      const y = (clientY - box.top) / box.height;
      if (x < 0 || x > 1 || y < 0 || y > 1) {
        continue;
      }
      const hitPage = Number(page.dataset.page);
      return highlights.highlights.findLast(
        (highlight) =>
          highlight.location.page === hitPage &&
          highlight.location.rects.some((rect) => rectContainsPoint(rect, x, y)),
      );
    }
    return undefined;
  }

  function handleStageClick(event: MouseEvent, stage: HTMLElement) {
    if (event.target instanceof Element && event.target.closest(".pdf-link") !== null) {
      return;
    }
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.toString().trim() !== "") {
      return;
    }
    if (activeHighlight) {
      setActiveHighlight(null);
      return;
    }
    const hit = highlightAt(stage, event.clientX, event.clientY);
    const reader = readerRef.current?.getBoundingClientRect();
    if (hit && reader) {
      setActiveHighlight({
        id: hit.id,
        x: event.clientX - reader.left,
        top: event.clientY - reader.top,
        bottom: event.clientY - reader.top,
        width: reader.width,
      });
      return;
    }
    if (openPanel || isViewMenuOpen) {
      setOpenPanel(null);
      setIsViewMenuOpen(false);
      return;
    }
    setChromeVisible((current) => !current);
  }

  function handleStageMouseUp(stage: HTMLElement) {
    const selection = window.getSelection();
    const reader = readerRef.current?.getBoundingClientRect();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0 || !reader) {
      return;
    }
    const range = selection.getRangeAt(0);
    const pages = Array.from(stage.querySelectorAll<HTMLElement>(".pdf-page[data-page]"));
    const parts = selectionToPageSelections(range, pages);
    if (parts.length === 0) {
      setPendingSelection(null);
      return;
    }
    const bounds = range.getBoundingClientRect();
    setActiveHighlight(null);
    setPendingSelection({
      parts,
      x: bounds.left + bounds.width / 2 - reader.left,
      top: bounds.top - reader.top,
      bottom: bounds.bottom - reader.top,
      width: reader.width,
    });
  }

  function changeBinding(next: BindingDirection) {
    setBindingDirection(next);
    saveBindingDirection(book.id, next).catch((reason: unknown) => {
      console.warn("Saving the binding direction failed", reason);
    });
  }

  const step = viewMode === "spread" ? 2 : 1;
  const showRightCanvas = viewMode === "spread" && pageNumber + 1 <= numPages;
  const rightPageNumber = pageNumber + 1;
  const isRtlBinding = bindingDirection === "rtl";
  const pageRangeLabel = showRightCanvas
    ? isRtlBinding
      ? `${rightPageNumber}–${pageNumber}`
      : `${pageNumber}–${rightPageNumber}`
    : `${pageNumber}`;
  const pageInputWidth = Math.max(2, String(numPages || 1).length);
  const sliderMaximum = Math.max(1, numPages);
  const sliderValue = Math.min(sliderMaximum, Math.max(1, pageNumber));
  const sliderProgress = numPages > 1 ? ((sliderValue - 1) / (numPages - 1)) * 100 : 0;
  const canTurnForward = document !== null && pageNumber + step <= document.numPages;
  const turnForward = () => setPageNumber((current) => Math.min(numPages, current + step));
  const turnBack = () => setPageNumber((current) => Math.max(1, current - step));
  const { pageBookmarks } = bookmarks;
  const sliderPosition = (page: number) => (numPages > 1 ? ((page - 1) / (numPages - 1)) * 100 : 0);
  // One mark: where going back leads, or after going back, where going forward leads.
  const historyPlace = history.back ?? history.forward;
  const goingBack = history.back !== null;
  const historyMarker =
    historyPlace === null
      ? null
      : {
          position: sliderPosition(historyPlace),
          label: t(goingBack ? "reader.backTo" : "reader.forwardTo", {
            place: t("reader.bookmarkPage", { page: historyPlace }),
          }),
          onGo: goingBack ? history.goBack : history.goForward,
        };
  const { pageHighlights } = highlights;
  const highlightedText = activeHighlight
    ? highlights.highlights.find((highlight) => highlight.id === activeHighlight.id)
    : undefined;

  async function saveSelectionHighlight(parts: PageSelection[], color: HighlightColor) {
    if (await highlights.saveSelection(parts, color)) {
      window.getSelection()?.removeAllRanges();
      setPendingSelection(null);
    }
  }

  async function deleteHighlight(id: number) {
    if (await highlights.remove(id)) {
      setActiveHighlight((current) => (current?.id === id ? null : current));
    }
  }

  function renderHighlightLayer(layerPageNumber: number | undefined) {
    if (layerPageNumber === undefined) {
      return null;
    }
    return (
      <div className="highlight-layer" aria-hidden="true">
        {highlights.highlights
          .filter((highlight) => highlight.location.page === layerPageNumber)
          .flatMap((highlight) =>
            highlight.location.rects.map((rect) => (
              <div
                key={`${highlight.id}-${rect.x}-${rect.y}`}
                className={`highlight-mark is-${highlight.color}${
                  highlight.id === activeHighlight?.id ? " is-active" : ""
                }`}
                data-highlight-id={highlight.id}
                style={{
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.width * 100}%`,
                  height: `${rect.height * 100}%`,
                }}
              />
            )),
          )}
      </div>
    );
  }

  function followLink(destination: PdfDestination) {
    closeLinkPreview();
    jumpTo(destination.page);
  }

  function renderLinkLayer(layerPageNumber: number | undefined) {
    const pageLinks = layerPageNumber === undefined ? undefined : links.get(layerPageNumber);
    if (!pageLinks || pageLinks.length === 0) {
      return null;
    }
    return (
      <div className="pdf-link-layer">
        {pageLinks.map((link) => {
          const style = {
            left: `${link.x * 100}%`,
            top: `${link.y * 100}%`,
            width: `${link.width * 100}%`,
            height: `${link.height * 100}%`,
          };
          if (link.kind === "web") {
            return (
              <a
                key={`${link.url}-${link.x}-${link.y}`}
                className="pdf-link"
                href={link.url}
                title={link.url}
                aria-label={link.url}
                draggable={false}
                style={style}
                onClick={(event) => {
                  event.preventDefault();
                  openBookLink(link.url);
                }}
              />
            );
          }
          const place = t("reader.bookmarkPage", { page: link.page });
          return (
            <a
              key={`page-${link.page}-${link.x}-${link.y}`}
              className="pdf-link"
              href={`#page=${link.page}`}
              aria-label={t("reader.goTo", { place })}
              draggable={false}
              style={style}
              onPointerEnter={(event) => {
                enterLink({
                  destination: link,
                  anchor: elementAnchor(event.currentTarget, readerRef.current),
                  layout: placedLayout,
                });
              }}
              onPointerLeave={leaveLink}
              onClick={(event) => {
                event.preventDefault();
                followLink(link);
              }}
            />
          );
        })}
      </div>
    );
  }

  return (
    <section
      ref={readerRef}
      className={`reader ambient${chrome.chromeShown ? " is-chrome-visible" : ""}`}
      aria-label={t("reader.aria")}
    >
      <div className="reader-drag-region" aria-hidden="true" />

      <div className="pdf-stage" ref={stageRef}>
        {error && (
          <div className="reader-error" role="alert">
            {error}
          </div>
        )}
        <div
          className={`pdf-spread ${viewMode === "spread" ? "is-spread" : "is-single"}${isRtlBinding ? " is-rtl" : ""}${error && !document ? " is-failed" : ""}`}
        >
          <div className="pdf-page" data-page={renderedPages[0]}>
            <canvas
              ref={canvasLeftRef}
              className="pdf-canvas"
              aria-label={t("app.pageLabel", { page: pageNumber })}
            />
            {renderHighlightLayer(renderedPages[0])}
            <div
              ref={textLayerLeftRef}
              className="text-layer"
              data-page={pageNumber}
              aria-hidden="true"
            />
            {renderLinkLayer(renderedPages[0])}
          </div>
          {showRightCanvas && (
            <div className="pdf-page" data-page={renderedPages[1]}>
              <canvas
                ref={canvasRightRef}
                className="pdf-canvas"
                aria-label={t("app.pageLabel", { page: rightPageNumber })}
              />
              {renderHighlightLayer(renderedPages[1])}
              <div
                ref={textLayerRightRef}
                className="text-layer"
                data-page={rightPageNumber}
                aria-hidden="true"
              />
              {renderLinkLayer(renderedPages[1])}
            </div>
          )}
        </div>
      </div>

      {hoveredLink && hoveredAnchor && (
        <PdfLinkPreview
          key={`${hoveredLink.destination.page}-${hoveredLink.destination.left}-${hoveredLink.destination.top}`}
          document={document}
          destination={hoveredLink.destination}
          scale={effectiveScale}
          anchor={hoveredAnchor}
          onGo={() => followLink(hoveredLink.destination)}
          onPointerEnter={keepLinkPreview}
          onPointerLeave={leaveLink}
        />
      )}

      {document && (
        <p className="reader-status" aria-hidden="true">
          {pageRangeLabel} / {numPages}
        </p>
      )}

      <ReaderTopBar
        {...topBarButtons}
        title={book.title}
        subtitle={
          document ? (
            <>
              {pageRangeLabel} / {numPages}
            </>
          ) : null
        }
        openPanel={openPanel}
        onTogglePanel={togglePanel}
        onHoverChange={chrome.setTopbarHovered}
        onFocusChange={chrome.setTopbarFocused}
        onBack={onBack}
      />

      {isViewMenuOpen && (
        <ReaderViewMenu>
          <LayoutSection
            layout={savedViewMode}
            note={
              savedViewMode === "spread" && zoomMode.kind === "fit-width"
                ? t("reader.fitWidthSpreadNote")
                : undefined
            }
            onChange={(next) => {
              changeViewMode(next);
              if (next === "spread" && zoomMode.kind === "fit-width") {
                setZoomMode({ kind: "fit-page" });
              }
            }}
          />
          <section>
            <h2>{t("reader.bindingHeading")}</h2>
            <div className="segmented" role="group" aria-label={t("reader.bindingHeading")}>
              <button
                type="button"
                aria-pressed={!isRtlBinding}
                onClick={() => changeBinding("ltr")}
              >
                {t("reader.bindingLtr")}
              </button>
              <button
                type="button"
                aria-pressed={isRtlBinding}
                onClick={() => changeBinding("rtl")}
              >
                {t("reader.bindingRtl")}
              </button>
            </div>
            <p>{isRtlBinding ? t("reader.bindingRtlNote") : t("reader.bindingLtrNote")}</p>
          </section>
          <ScaleSection
            heading={t("reader.zoomHeading")}
            value={`${Math.round(effectiveScale * 100)}%`}
            decrease={{
              label: t("reader.zoomOut"),
              shortcut: shortcutHint(keymap, "reader.zoomOut")?.label,
              onClick: () => adjustZoom(-manualZoomStep),
            }}
            increase={{
              label: t("reader.zoomIn"),
              shortcut: shortcutHint(keymap, "reader.zoomIn")?.label,
              onClick: () => adjustZoom(manualZoomStep),
            }}
          >
            <div className="segmented" role="group" aria-label={t("reader.fitHeading")}>
              <button
                type="button"
                aria-pressed={zoomMode.kind === "fit-page"}
                aria-keyshortcuts={fitPageHint?.aria}
                onClick={() => setZoomMode({ kind: "fit-page" })}
              >
                {t("reader.fitPage")}
                {showHints && fitPageHint && <kbd aria-hidden="true">{fitPageHint.label}</kbd>}
              </button>
              <button
                type="button"
                aria-pressed={zoomMode.kind === "fit-width"}
                aria-keyshortcuts={fitWidthHint?.aria}
                onClick={() => setZoomMode({ kind: "fit-width" })}
              >
                {t("reader.fitWidth")}
                {showHints && fitWidthHint && <kbd aria-hidden="true">{fitWidthHint.label}</kbd>}
              </button>
            </div>
          </ScaleSection>
        </ReaderViewMenu>
      )}

      {(bookmarks.error || highlights.error) && (
        <div className="reader-bookmark-error" role="alert">
          {bookmarks.error || highlights.error}
        </div>
      )}

      {pendingSelection && (
        <SelectionHighlightToolbar
          style={floatingStyle(pendingSelection)}
          busy={highlights.busy}
          onPick={(color) => void saveSelectionHighlight(pendingSelection.parts, color)}
        />
      )}

      {activeHighlight && highlightedText && (
        <HighlightActionsToolbar
          key={highlightedText.id}
          anchor={activeHighlight}
          color={highlightedText.color}
          note={highlightedText.note}
          busy={highlights.busy}
          onRecolor={(color) => void highlights.recolor(highlightedText.id, color)}
          onSaveNote={(note) => highlights.saveNote(highlightedText.id, note)}
          onRemove={() => void deleteHighlight(highlightedText.id)}
        />
      )}

      {openPanel && (
        <ReaderSheet
          panel={openPanel}
          count={
            openPanel === "bookmarks"
              ? pageBookmarks.length
              : openPanel === "highlights"
                ? pageHighlights.length
                : 0
          }
          onClose={() => setOpenPanel(null)}
        >
          {openPanel === "toc" && (
            <div className="reader-sheet-scroll">
              {outline.outline.length === 0 ? (
                <p className="reader-sheet-message">
                  {outline.loaded ? t("reader.noToc") : t("reader.loadingToc")}
                </p>
              ) : (
                <OutlineList
                  nodes={outline.outline}
                  parentPath=""
                  depth={0}
                  activeKey={outline.activeKey}
                  onSelect={(page) => jumpTo(page, "toc")}
                />
              )}
            </div>
          )}
          {openPanel === "search" && (
            <BookSearchPanel
              query={search.query}
              onQueryChange={search.setQuery}
              onSubmit={() => void search.submit()}
              submittedQuery={search.submittedQuery}
              searching={search.searching}
              error={search.error}
              results={search.results}
              describeResult={(result) => ({
                title: t("reader.bookmarkPage", { page: result.pageNumber }),
                label: t("reader.goToResult", { page: result.pageNumber }),
                active: result.pageNumber === pageNumber,
              })}
              onSelectResult={(result) => jumpTo(result.pageNumber, "search")}
            />
          )}
          {openPanel === "highlights" && (
            <HighlightList
              loaded={highlights.loaded}
              error={highlights.error}
              busy={highlights.busy}
              entries={pageHighlights.map((highlight) => ({
                key: highlight.id,
                color: highlight.color,
                active: renderedPages.includes(highlight.location.page),
                place: t("reader.bookmarkPage", { page: highlight.location.page }),
                text: highlight.text,
                note: highlight.note,
                goLabel: t("reader.goToHighlight", { page: highlight.location.page }),
                removeLabel: t("reader.removeHighlightOnPage", { page: highlight.location.page }),
                onGo: () => jumpTo(highlight.location.page, "highlights"),
                onRemove: () => void deleteHighlight(highlight.id),
              }))}
            />
          )}
          {openPanel === "bookmarks" && (
            <BookmarkList
              loaded={bookmarks.loaded}
              error={bookmarks.error}
              busy={bookmarks.busy}
              emptyMessage={t("reader.noBookmarks")}
              entries={pageBookmarks.map((bookmark) => ({
                key: bookmark.location.page,
                active: bookmark.location.page === pageNumber,
                title: t("reader.bookmarkPage", { page: bookmark.location.page }),
                detail: t("reader.bookmarkSaved"),
                goLabel: t("reader.goToBookmark", { page: bookmark.location.page }),
                removeLabel: t("reader.removePageBookmark", { page: bookmark.location.page }),
                onGo: () => jumpTo(bookmark.location.page, "bookmarks"),
                onRemove: () => void bookmarks.remove(bookmark.location.page),
              }))}
            />
          )}
        </ReaderSheet>
      )}

      <ReaderBottomBar
        left={{
          label: isRtlBinding ? t("reader.nextPage") : t("reader.previousPage"),
          disabled: isRtlBinding ? !canTurnForward : pageNumber <= 1,
          onClick: isRtlBinding ? turnForward : turnBack,
        }}
        right={{
          label: isRtlBinding ? t("reader.previousPage") : t("reader.nextPage"),
          disabled: isRtlBinding ? pageNumber <= 1 : !canTurnForward,
          onClick: isRtlBinding ? turnBack : turnForward,
        }}
        counter={
          isEditingPage ? (
            <form
              className="page-count is-editing"
              onSubmit={(event) => {
                event.preventDefault();
                finishEditingPage();
              }}
            >
              <input
                ref={pageInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label={t("reader.pageNumber")}
                value={pageInputValue}
                size={pageInputWidth}
                onChange={(event) =>
                  setPageInputValue(event.target.value.replaceAll(/[^0-9]/g, ""))
                }
                onBlur={() => finishEditingPage()}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    cancelEditingPage();
                  }
                }}
              />
              <span>/ {numPages}</span>
            </form>
          ) : (
            <button
              type="button"
              className="page-count"
              aria-label={t("reader.goToPage")}
              onClick={startEditingPage}
              disabled={!document}
            >
              {pageRangeLabel} <span>/ {document?.numPages ?? "–"}</span>
            </button>
          )
        }
        rtl={isRtlBinding}
        slider={
          <input
            id="reader-page-slider"
            type="range"
            min={1}
            max={sliderMaximum}
            step={1}
            value={sliderValue}
            aria-label={t("reader.pageSlider")}
            aria-valuetext={t("reader.pageOfTotal", {
              current: sliderValue,
              total: numPages || 1,
            })}
            disabled={!document}
            dir={isRtlBinding ? "rtl" : "ltr"}
            style={{ "--page-progress": `${sliderProgress}%` }}
            onChange={(event) => jumpTo(Number(event.target.value), "slider")}
          />
        }
        markers={
          document
            ? pageBookmarks.map((bookmark) => ({
                key: bookmark.location.page,
                position: sliderPosition(bookmark.location.page),
                current: bookmark.location.page === pageNumber,
                label: t("reader.sliderBookmark", { page: bookmark.location.page }),
                tooltip: t("reader.bookmarkPage", { page: bookmark.location.page }),
                onGo: () => jumpTo(bookmark.location.page),
              }))
            : []
        }
        seek={{
          min: 1,
          max: sliderMaximum,
          onSeek: (page) => jumpTo(page, "slider"),
          renderHover: (page) => (
            <PdfPagePreview
              document={document}
              cache={previewCache}
              pageNumber={page}
              label={`${page} / ${numPages}`}
            />
          ),
        }}
        history={historyMarker}
      />
    </section>
  );
}
