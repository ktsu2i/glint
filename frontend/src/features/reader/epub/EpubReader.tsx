import { use, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { TextAaIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import type { FoliateShowAnnotationDetail, View } from "foliate-js/view.js";
import type { EpubBookmark, EpubHighlight, EpubSpacing, HighlightColor } from "../api";
import type { BookFile } from "../../../shared/api/books";
import { BookmarkList, HighlightList } from "../common/AnnotationLists";
import { BookSearchPanel } from "../common/BookSearchPanel";
import { LinkPreview } from "../common/LinkPreview";
import {
  floatingStyle,
  HighlightActionsToolbar,
  SelectionHighlightToolbar,
  type FloatingAnchor,
} from "../common/HighlightToolbars";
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
import {
  ChoiceSection,
  LayoutSection,
  ReaderViewMenu,
  ScaleSection,
} from "../common/ReaderViewMenu";
import { useReadAloud } from "../common/speech";
import { useBookSearch } from "../common/useBookSearch";
import { useJumpHistory } from "../common/useJumpHistory";
import { usePageLayout } from "../common/usePageLayout";
import type { ReaderPreferences } from "../common/readerPreferences";
import { useReaderChrome } from "../common/useReaderChrome";
import { EPUB_FONT_SCALE_STEP, EPUB_MAX_FONT_SCALE, EPUB_MIN_FONT_SCALE } from "./epubContent";
import { isEditableTarget, isElementLike } from "../../../shared/lib/editableTarget";
import { rangeAnchor } from "./epubDom";
import { tocLabelAt } from "./sectionAt";
import { useEpubBookmarks, useEpubHighlights, type ReaderLocation } from "./useEpubAnnotations";
import { useEpubReadAloud } from "./useEpubReadAloud";
import { useEpubNote } from "./useEpubNote";
import { useEpubSettings } from "./useEpubSettings";
import { useFoliateView, type FoliateHandlers } from "./useFoliateView";
import { usePlaceLabels } from "./usePlaceLabels";
import { useEventListener } from "../../../shared/lib/useEventListener";
import { actionForEvent, type ShortcutAction } from "../../../shared/shortcuts/keymap";
import { useKeymap } from "../../../shared/shortcuts/useKeymap";
import "../common/reader.css";
import "./epub.css";

type PendingSelection = FloatingAnchor & {
  cfi: string;
  text: string;
  section: number;
  doc: Document;
};

type ActiveHighlight = FloatingAnchor & { id: number };

type TurnDirection = "left" | "right" | "next" | "prev";

function progressPercent(bookmark: EpubBookmark): number {
  return Math.round(bookmark.location.progress * 100);
}

/** Names a place left by a jump: its section, or how far into the book it is. */
function placeOf(place: ReaderLocation): string {
  return place.tocLabel || `${Math.round(place.fraction * 100)}%`;
}

const wheelTurnThreshold = 60;
const wheelCooldownMilliseconds = 450;
const sliderSteps = 1000;

// The search comes first, as ⌘F also works from a text field.
const epubActions = [
  ...panelActions,
  ...topBarActions,
  "reader.back",
  "reader.forward",
  "reader.nextPage",
  "reader.previousPage",
  "reader.pageLeft",
  "reader.pageRight",
] as const satisfies readonly ShortcutAction[];

const turnDirections: Partial<Record<ShortcutAction, TurnDirection>> = {
  "reader.pageLeft": "left",
  "reader.pageRight": "right",
  "reader.nextPage": "next",
  "reader.previousPage": "prev",
};

type EpubReaderProps = {
  book: BookFile;
  initialSection?: number;
  onPageChange: (section: number, sectionCount: number, cfi: string) => void;
  onBack?: () => void;
  /** The reader settings, loaded when the book was opened. */
  preferences: Promise<ReaderPreferences>;
};

export function EpubReader({
  book,
  initialSection = 1,
  onPageChange,
  onBack,
  preferences,
}: EpubReaderProps) {
  const { showBarsOnOpen, defaultLayout } = use(preferences);
  const initialCfi = book.initialCfi ?? "";
  const { t } = useTranslation();
  const stageRef = useRef<HTMLDivElement>(null);
  const handlersRef = useRef<FoliateHandlers | null>(null);
  // foliate-js asks for highlights while it draws a section, outside React's
  // render, so it reads them here.
  const highlightsRef = useRef<EpubHighlight[]>([]);
  const pageRangeRef = useRef<Range | null>(null);
  // foliate-js reports the same place again when the layout settles; only a move closes a note.
  const placeRef = useRef("");
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<ActiveHighlight | null>(null);
  const readerRef = useRef<HTMLElement>(null);
  const { note: openNote, open: openNoteAt, close: closeNote } = useEpubNote(readerRef);

  const pageLayout = usePageLayout(book, defaultLayout);
  const { view, toc, location, error } = useFoliateView({
    stageRef,
    url: book.url,
    initialCfi,
    initialSection,
    handlersRef,
    highlightsRef,
    initialLayout: pageLayout.initial,
    onSettingsLoaded: (saved) => settings.apply(saved),
    onRelocate: (next, pageRange) => {
      setPendingSelection(null);
      setActiveHighlight(null);
      if (next.cfi !== placeRef.current) {
        closeNote();
      }
      placeRef.current = next.cfi;
      pageRangeRef.current = pageRange;
      if (next.sectionCount > 0) {
        onPageChange(next.section, next.sectionCount, next.cfi);
      }
    },
    onLink: (detail, foliateView) => {
      if (openNoteAt(foliateView, detail, () => history.record())) {
        return true;
      }
      history.record();
      return false;
    },
  });
  const history = useJumpHistory<ReaderLocation>({
    current: location,
    same: (a, b) => a.cfi === b.cfi,
    go: (place) => void view?.goTo(place.cfi),
  });
  const { openPanel, setOpenPanel, togglePanel } = useReaderPanel();
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false);
  const chrome = useReaderChrome({
    panelOpen: openPanel !== null || isViewMenuOpen,
    showOnOpen: showBarsOnOpen,
  });
  const { setChromeVisible } = chrome;
  const search = useBookSearch(book.id);
  const settings = useEpubSettings(view, pageLayout.layout);
  const fontScale = settings.settings.epubFontScale;
  const spacingOptions: { value: EpubSpacing; label: string }[] = [
    { value: "narrow", label: t("reader.spacingNarrow") },
    { value: "normal", label: t("reader.spacingNormal") },
    { value: "wide", label: t("reader.spacingWide") },
  ];
  const highlights = useEpubHighlights(book.id, view, location, highlightsRef);
  const bookmarks = useEpubBookmarks(book.id, location);
  const placeName = usePlaceLabels(view, openPanel, highlights.highlights, bookmarks.bookmarks);
  const readAloud = useReadAloud();

  const annotationHitRef = useRef(false);
  const keymap = useKeymap();

  useEpubReadAloud({ readAloud, view, pageCFI: location?.cfi ?? "", pageRangeRef });

  const isReady = view !== null && location !== null;
  const { pageBookmarked, busy: bookmarkBusy, togglePage: toggleBookmark } = bookmarks;
  const topBarButtons = useMemo<TopBarButtons>(
    () => ({
      ready: isReady,
      readAloud: {
        supported: readAloud.supported,
        active: readAloud.active,
        onToggle: readAloud.toggle,
      },
      bookmark: {
        label: pageBookmarked ? t("reader.removeBookmarkHere") : t("reader.saveBookmarkHere"),
        active: pageBookmarked,
        disabled: bookmarkBusy,
        onToggle: () => void toggleBookmark(),
      },
      viewMenu: {
        open: isViewMenuOpen,
        icon: <TextAaIcon size={17} weight="regular" />,
        onToggle: () => setIsViewMenuOpen((current) => !current),
      },
    }),
    [
      isReady,
      readAloud.supported,
      readAloud.active,
      readAloud.toggle,
      pageBookmarked,
      bookmarkBusy,
      toggleBookmark,
      isViewMenuOpen,
      setIsViewMenuOpen,
      t,
    ],
  );

  const toggleChrome = useCallback(() => {
    if (openPanel || isViewMenuOpen) {
      setOpenPanel(null);
      setIsViewMenuOpen(false);
      return;
    }
    setChromeVisible((current) => !current);
  }, [isViewMenuOpen, openPanel, setChromeVisible, setIsViewMenuOpen, setOpenPanel]);

  const turnPage = useCallback(
    (direction: TurnDirection) => {
      if (!view) {
        return;
      }
      const turn =
        direction === "left"
          ? view.goLeft()
          : direction === "right"
            ? view.goRight()
            : direction === "next"
              ? view.next()
              : view.prev();
      turn.catch(() => {});
    },
    [view],
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const action = actionForEvent(event, keymap, epubActions);
      if (action) {
        event.preventDefault();
        const direction = turnDirections[action];
        if (direction) {
          turnPage(direction);
          setChromeVisible(false);
        } else if (isPanelAction(action)) {
          togglePanel(panelShortcuts[action]);
        } else if (isTopBarAction(action)) {
          pressTopBarButton(action, topBarButtons);
        } else if (action === "reader.back") {
          history.goBack();
        } else {
          history.goForward();
        }
        return;
      }
      const modified = event.metaKey || event.ctrlKey || event.altKey;
      if (event.key === "Escape" && !modified && !isEditableTarget(event.target)) {
        if (openNote) {
          closeNote();
        } else if (pendingSelection || activeHighlight) {
          pendingSelection?.doc.getSelection()?.removeAllRanges();
          setPendingSelection(null);
          setActiveHighlight(null);
        } else {
          toggleChrome();
        }
      }
    },
    [
      activeHighlight,
      pendingSelection,
      openNote,
      closeNote,
      setChromeVisible,
      toggleChrome,
      keymap,
      togglePanel,
      topBarButtons,
      turnPage,
      history,
    ],
  );

  const wheelRef = useRef({ total: 0, lockedUntil: 0 });
  const handleWheel = useCallback(
    (event: WheelEvent) => {
      if (event.ctrlKey) {
        return;
      }
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const state = wheelRef.current;
      const now = performance.now();
      if (now < state.lockedUntil) {
        state.total = 0;
        return;
      }
      state.total += delta;
      if (Math.abs(state.total) < wheelTurnThreshold) {
        return;
      }
      turnPage(state.total > 0 ? "next" : "prev");
      state.total = 0;
      state.lockedUntil = now + wheelCooldownMilliseconds;
    },
    [turnPage],
  );

  const handleClick = useCallback(
    (event: MouseEvent) => {
      if (!isElementLike(event.target)) {
        return;
      }
      // foliate-js follows links itself.
      if (event.target.closest("a[href]") !== null) {
        return;
      }
      const selection = event.target.ownerDocument.getSelection();
      if (selection && !selection.isCollapsed && selection.toString().trim() !== "") {
        return;
      }
      // foliate-js reports a click on a highlight after this handler; wait for it.
      annotationHitRef.current = false;
      window.setTimeout(() => {
        if (annotationHitRef.current) {
          annotationHitRef.current = false;
          return;
        }
        if (openNote) {
          closeNote();
          return;
        }
        if (activeHighlight) {
          setActiveHighlight(null);
          return;
        }
        toggleChrome();
      }, 0);
    },
    [activeHighlight, openNote, closeNote, toggleChrome],
  );

  const handleSelection = useCallback(
    (doc: Document, index: number) => {
      const selection = doc.getSelection();
      if (!view || !selection || selection.isCollapsed || selection.rangeCount === 0) {
        return;
      }
      const range = selection.getRangeAt(0);
      const text = range.toString().trim();
      const anchor = rangeAnchor(range, readerRef.current);
      if (!text || !anchor) {
        return;
      }
      let cfi: string;
      try {
        cfi = view.getCFI(index, range);
      } catch {
        return;
      }
      setActiveHighlight(null);
      setPendingSelection({ ...anchor, cfi, text, section: index + 1, doc });
    },
    [view],
  );

  const handleAnnotation = useCallback(
    (detail: FoliateShowAnnotationDetail) => {
      const highlight = highlightsRef.current.find((entry) => entry.location.cfi === detail.value);
      const anchor = rangeAnchor(detail.range, readerRef.current);
      if (!highlight || !anchor) {
        return;
      }
      annotationHitRef.current = true;
      setPendingSelection(null);
      setActiveHighlight({ ...anchor, id: highlight.id });
    },
    [highlightsRef],
  );

  const clearSelection = useCallback(() => setPendingSelection(null), []);

  useLayoutEffect(() => {
    handlersRef.current = {
      handleKeyDown,
      handleWheel,
      handleClick,
      handleSelection,
      handleAnnotation,
      clearSelection,
    };
  }, [handleKeyDown, handleWheel, handleClick, handleSelection, handleAnnotation, clearSelection]);

  useEventListener(window, "keydown", handleKeyDown);

  /** Moves by a jump rather than a page turn, so the history can return. */
  function jumpTo(target: string, group?: string) {
    history.record(group);
    void view?.goTo(target);
  }

  function jumpToFraction(fraction: number, group?: string) {
    history.record(group);
    void view?.goToFraction(fraction);
  }

  async function openSearchResult(foliateView: View, section: number) {
    history.record("search");
    let target: string | number = section - 1;
    foliateView.clearSearch();
    try {
      for await (const found of foliateView.search({
        query: search.submittedQuery,
        index: section - 1,
      })) {
        if (found === "done") {
          break;
        }
        if ("cfi" in found) {
          target = found.cfi;
          break;
        }
      }
    } catch (reason) {
      console.warn("Finding the match in the section failed", reason);
    }
    await foliateView.goTo(target);
  }

  async function saveSelectionHighlight(selection: PendingSelection, color: HighlightColor) {
    if (await highlights.save(selection, color)) {
      selection.doc.getSelection()?.removeAllRanges();
      setPendingSelection(null);
    }
  }

  const percent = Math.round((location?.fraction ?? 0) * 100);
  const sliderValue = Math.round((location?.fraction ?? 0) * sliderSteps);
  const selectedHighlight = activeHighlight
    ? highlights.highlights.find((entry) => entry.id === activeHighlight.id)
    : undefined;
  const isRtl = view?.book?.dir === "rtl";
  const sectionLabel = location?.tocLabel ?? "";
  // One mark: where going back leads, or after going back, where going forward leads.
  const historyPlace = history.back ?? history.forward;
  const goingBack = history.back !== null;
  const historyMarker =
    historyPlace === null
      ? null
      : {
          position: historyPlace.fraction * 100,
          label: t(goingBack ? "reader.backTo" : "reader.forwardTo", {
            place: placeOf(historyPlace),
          }),
          onGo: goingBack ? history.goBack : history.goForward,
        };

  return (
    <section
      ref={readerRef}
      className={`reader ambient epub-reader${chrome.chromeShown ? " is-chrome-visible" : ""}`}
      aria-label={t("reader.epubAria")}
    >
      <div className="reader-drag-region" aria-hidden="true" />

      <div
        className={`epub-stage${isReady ? "" : " is-loading"}`}
        ref={stageRef}
        onWheel={(event) => handleWheel(event.nativeEvent)}
      />
      {error && (
        <div className="reader-error" role="alert">
          {error}
        </div>
      )}

      {isReady && (
        <p className="reader-status" aria-hidden="true">
          {sectionLabel ? `${sectionLabel} · ${percent}%` : `${percent}%`}
        </p>
      )}

      <ReaderTopBar
        {...topBarButtons}
        title={book.title}
        subtitle={sectionLabel || null}
        openPanel={openPanel}
        onTogglePanel={togglePanel}
        onHoverChange={chrome.setTopbarHovered}
        onFocusChange={chrome.setTopbarFocused}
        onBack={onBack}
      />

      {isViewMenuOpen && (
        <ReaderViewMenu>
          <LayoutSection
            layout={pageLayout.layout}
            note={t("reader.epubSpreadNote")}
            onChange={pageLayout.changeLayout}
          />
          <ScaleSection
            heading={t("reader.textSize")}
            value={`${fontScale}%`}
            decrease={{
              label: t("reader.smallerText"),
              disabled: fontScale <= EPUB_MIN_FONT_SCALE,
              onClick: () => settings.change({ epubFontScale: fontScale - EPUB_FONT_SCALE_STEP }),
            }}
            increase={{
              label: t("reader.largerText"),
              disabled: fontScale >= EPUB_MAX_FONT_SCALE,
              onClick: () => settings.change({ epubFontScale: fontScale + EPUB_FONT_SCALE_STEP }),
            }}
            reset={{
              label: t("reader.defaultTextSize"),
              pressed: fontScale === 100,
              onClick: () => settings.change({ epubFontScale: 100 }),
            }}
          />
          <ChoiceSection
            heading={t("reader.font")}
            value={settings.settings.epubFont}
            options={[
              { value: "original", label: t("reader.fontOriginal") },
              { value: "serif", label: t("reader.fontSerif") },
              { value: "sans", label: t("reader.fontSans") },
            ]}
            onChange={(epubFont) => settings.change({ epubFont })}
          />
          <ChoiceSection
            heading={t("reader.lineHeight")}
            value={settings.settings.epubLineHeight}
            options={spacingOptions}
            onChange={(epubLineHeight) => settings.change({ epubLineHeight })}
          />
          <ChoiceSection
            heading={t("reader.margins")}
            value={settings.settings.epubMargin}
            options={spacingOptions}
            onChange={(epubMargin) => settings.change({ epubMargin })}
          />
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
          onPick={(color) => void saveSelectionHighlight(pendingSelection, color)}
        />
      )}

      {activeHighlight && selectedHighlight && (
        <HighlightActionsToolbar
          key={selectedHighlight.id}
          anchor={activeHighlight}
          color={selectedHighlight.color}
          note={selectedHighlight.note}
          busy={highlights.busy}
          onRecolor={(color) => void highlights.recolor(selectedHighlight.id, color)}
          onSaveNote={(note) => highlights.saveNote(selectedHighlight.id, note)}
          onRemove={() =>
            void highlights.remove(selectedHighlight.id, () => setActiveHighlight(null))
          }
        />
      )}

      {openNote && (
        <LinkPreview
          anchor={openNote.anchor}
          label={t("reader.footnote")}
          goLabel={t("reader.goToFootnote")}
          onGo={() => {
            closeNote();
            jumpTo(openNote.href);
          }}
        >
          <p className="epub-note">{openNote.paragraphs.join("\n\n")}</p>
        </LinkPreview>
      )}

      {openPanel && view && (
        <ReaderSheet
          panel={openPanel}
          count={
            openPanel === "highlights"
              ? highlights.highlights.length
              : openPanel === "bookmarks"
                ? bookmarks.bookmarks.length
                : 0
          }
          onClose={() => setOpenPanel(null)}
        >
          {openPanel === "toc" && (
            <div className="reader-sheet-scroll">
              {toc.length === 0 ? (
                <p className="reader-sheet-message">{t("reader.noToc")}</p>
              ) : (
                <ul className="reader-toc-list">
                  {toc.map((line) => (
                    <li key={line.key}>
                      <button
                        type="button"
                        className={`reader-toc-item${line.href === location?.tocHref ? " is-active" : ""}`}
                        style={{ paddingLeft: `${10 + line.depth * 14}px` }}
                        onClick={() => jumpTo(line.href, "toc")}
                      >
                        <span className="reader-toc-title">
                          {line.label || t("reader.untitled")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {openPanel === "bookmarks" && (
            <BookmarkList
              loaded={bookmarks.loaded}
              error={bookmarks.error}
              busy={bookmarks.busy}
              emptyMessage={t("reader.noEpubBookmarks")}
              entries={bookmarks.bookmarks.map((bookmark) => ({
                key: bookmark.location.cfi,
                active: bookmarks.pageBookmarks.includes(bookmark),
                title: placeName(bookmark),
                detail: `${progressPercent(bookmark)}%`,
                goLabel: t("reader.goToBookmarkIn", { place: placeName(bookmark) }),
                removeLabel: t("reader.removeBookmarkIn", { place: placeName(bookmark) }),
                onGo: () => jumpTo(bookmark.location.cfi, "bookmarks"),
                onRemove: () => void bookmarks.remove(bookmark),
              }))}
            />
          )}
          {openPanel === "highlights" && (
            <HighlightList
              loaded={highlights.loaded}
              error=""
              busy={highlights.busy}
              entries={highlights.highlights.map((highlight) => ({
                key: highlight.id,
                color: highlight.color,
                active: highlight.location.section === location?.section,
                place: placeName(highlight),
                text: highlight.text,
                note: highlight.note,
                goLabel: t("reader.goToHighlightIn", { place: placeName(highlight) }),
                removeLabel: t("reader.removeHighlightIn", { place: placeName(highlight) }),
                onGo: () => jumpTo(highlight.location.cfi, "highlights"),
                onRemove: () =>
                  void highlights.remove(highlight.id, () => setActiveHighlight(null)),
              }))}
            />
          )}
          {openPanel === "search" && (
            <BookSearchPanel
              query={search.query}
              onQueryChange={search.setQuery}
              onSubmit={() => {
                // foliate-js keeps marks of the last search; a new one starts clean.
                view.clearSearch();
                void search.submit();
              }}
              submittedQuery={search.submittedQuery}
              searching={search.searching}
              error={search.error}
              results={search.results}
              describeResult={(result) => {
                const title =
                  result.headingPath || t("reader.sectionNumber", { number: result.pageNumber });
                return {
                  title,
                  label: t("reader.goToSection", { title }),
                  active: result.pageNumber === location?.section,
                };
              }}
              onSelectResult={(result) => void openSearchResult(view, result.pageNumber)}
            />
          )}
        </ReaderSheet>
      )}

      <ReaderBottomBar
        left={{
          label: isRtl ? t("reader.nextPage") : t("reader.previousPage"),
          disabled: !isReady,
          onClick: () => turnPage("left"),
        }}
        right={{
          label: isRtl ? t("reader.previousPage") : t("reader.nextPage"),
          disabled: !isReady,
          onClick: () => turnPage("right"),
        }}
        counter={<span className="page-count epub-page-count">{percent}%</span>}
        rtl={isRtl}
        slider={
          <input
            type="range"
            min={0}
            max={sliderSteps}
            step={1}
            value={sliderValue}
            aria-label={t("reader.progressSlider")}
            aria-valuetext={`${percent}%`}
            disabled={!isReady}
            dir={isRtl ? "rtl" : "ltr"}
            style={{ "--page-progress": `${sliderValue / (sliderSteps / 100)}%` }}
            onChange={(event) => jumpToFraction(Number(event.target.value) / sliderSteps, "slider")}
          />
        }
        markers={
          isReady
            ? bookmarks.bookmarks.map((bookmark) => {
                const place = `${placeName(bookmark)} · ${progressPercent(bookmark)}%`;
                return {
                  key: bookmark.location.cfi,
                  position: bookmark.location.progress * 100,
                  current: bookmarks.pageBookmarks.includes(bookmark),
                  label: t("reader.goToBookmarkIn", { place }),
                  tooltip: place,
                  onGo: () => jumpTo(bookmark.location.cfi),
                };
              })
            : []
        }
        seek={{
          min: 0,
          max: sliderSteps,
          onSeek: (value) => jumpToFraction(value / sliderSteps, "slider"),
          renderHover: (value) => {
            const title = tocLabelAt(view, value / sliderSteps);
            return (
              <>
                {title && <span className="reader-slider-hover-title">{title}</span>}
                <span className="reader-slider-hover-label">
                  {Math.round((value / sliderSteps) * 100)}%
                </span>
              </>
            );
          },
        }}
        history={historyMarker}
      />
    </section>
  );
}
