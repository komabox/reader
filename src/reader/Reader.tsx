// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAutoAdvance } from "../auto/useAutoAdvance";
import { Chrome } from "../chrome/Chrome";
import { TransferBanner } from "../chrome/TransferBanner";
import { CloseIcon } from "../controls/CloseIcon";
import { readerCssVars } from "../layout/cssVars";
import { buildProgressSegments } from "../layout/progress";
import type { KeyContext, ReaderAction, ReaderPanel } from "../navigation/keys";
import { useKeyboard } from "../navigation/useKeyboard";
import { PagedView } from "../pages/PagedView";
import type { StripViewHandle } from "../pages/StripView";
import { usePageAssets } from "../pages/usePageAssets";
import type { ReaderMessages } from "../settings/types";
import { useReaderSettings } from "../settings/useReaderSettings";
import type { ChapterRef, ReaderProps } from "../types";
import { useAnnouncer } from "../util/a11y";
import { useFocusTrap } from "../util/focusTrap";
import { DEFAULT_MESSAGES, formatMessage } from "../util/i18n";
import { usePrefersReducedMotion } from "../util/reducedMotion";
import { LazyPanel, LazySlot } from "./PanelBoundary";
import { useChapterSession } from "./useChapterSession";
import { useReadingPosition } from "./useReadingPosition";
import { useViewportLock } from "./useViewportLock";

function isProgressTrack(element: Element): boolean {
  return element.closest(".kx-progress") !== null;
}

// Optional panels and the end card are code-split so the entry only pays for
// them when a panel opens or the final page is reached. The chunk keeps its
// dialog role in a stable fallback shell, so focus trapping and modal
// semantics exist from the first frame while the panel loads.
const LazySettingsPanel = lazy(() => import("../controls/SettingsPanel"));
const LazyChapterPanel = lazy(() => import("../controls/ChapterPanel"));
const LazyShortcutsSheet = lazy(() => import("../controls/ShortcutsSheet"));
const LazyEndCard = lazy(() => import("../controls/EndCard"));
const LazyToolbarRail = lazy(() => import("../controls/ToolbarRail"));
const LazyProgressBar = lazy(() => import("../controls/ProgressBar"));
const LazyChapterSelector = lazy(() => import("../controls/ChapterSelector"));
// The long-strip layout is only used in strip mode. Loading it on demand keeps
// paged mode, the default, from paying for a second layout in the entry budget.
const LazyStripView = lazy(() => import("../pages/StripView"));

/**
 * Top-level reader shell: composes settings, chapter session, page assets,
 * reading position, viewport lock, chrome, and lazy panels.
 *
 * Chapter and page can be controlled (`chapterId` / `page`) or uncontrolled
 * (`initialChapterId` / `initialPage`). Settings follow D11 precedence:
 * controlled `settings` > stored settings > `defaultSettings` layered over
 * device defaults. Supplying `settings` disables persistence.
 *
 * @example
 * ```tsx
 * import { Reader } from "komabox-reader";
 * import "komabox-reader/styles.css";
 *
 * <Reader
 *   source={source}
 *   initialChapterId="c1"
 *   onPageChange={(page, chapter) => saveProgress(chapter.id, page)}
 * />
 * ```
 */
export function Reader(props: ReaderProps) {
  const messages = useMemo<ReaderMessages>(
    () => ({ ...DEFAULT_MESSAGES, ...props.messages }),
    [props.messages],
  );

  const [chromeVisible, setChromeVisible] = useState(true);
  const [panel, setPanel] = useState<ReaderPanel | null>(null);
  const toggleChrome = useCallback(() => setChromeVisible((visible) => !visible), []);
  const openPanel = useCallback((next: ReaderPanel) => {
    setPanel(next);
    // Panels live inside the chrome overlay; opening one must not leave it
    // visibility-hidden when the chrome was previously hidden.
    setChromeVisible(true);
  }, []);
  const closePanel = useCallback(() => setPanel(null), []);

  const { device, caps, settings, updateSettings } = useReaderSettings({
    settings: props.settings,
    defaultSettings: props.defaultSettings,
    storage: props.storage,
    storageKey: props.storageKey,
    onSettingsChange: props.onSettingsChange,
  });

  const session = useChapterSession({
    source: props.source,
    chapterId: props.chapterId,
    initialChapterId: props.initialChapterId,
    pollIntervalMs: props.pollIntervalMs,
    listOpen: panel === "chapters",
    messages,
    onError: props.onError,
    onChapterRequest: props.onChapterRequest,
  });

  const assets = usePageAssets({
    chapter: session.chapter,
    source: props.source,
    messages,
    watchdogMs: props.watchdogMs,
    onError: props.onError,
  });

  const position = useReadingPosition({
    chapter: session.chapter,
    page: props.page,
    initialPage: props.initialPage,
    settings,
    sizes: assets.sizes,
    onPageChange: props.onPageChange,
  });

  const [announce, announcer] = useAnnouncer();
  const prefersReducedMotion = usePrefersReducedMotion();

  // The reader root is the fullscreen target; the layer wraps every modal panel
  // so one focus trap and one scrim serve settings, chapters, comments and
  // shortcuts.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelLayerRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<StripViewHandle | null>(null);
  const panelOpen = panel !== null;

  useFocusTrap(panelLayerRef, panelOpen, {
    fallbackRef: rootRef,
    shouldRestore: (element) => !isProgressTrack(element),
  });
  const focusReaderRoot = useCallback(() => {
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  const viewport = useViewportLock({
    rootRef,
    rotationEnabled: settings.lockRotation && caps.rotationLock,
    rotationLockFailedMessage: messages.rotationLockFailed,
  });

  // Auto-advance never turns past the final spread; returning false lets the
  // hook stop itself instead of looping on the end of a chapter.
  const { page, spreadIndex, spreads, endCardOpen, jumpToSpread, turn, reportVisiblePage } =
    position;
  const handleAutoPageTurn = useCallback(() => {
    if (spreads.length === 0) return false;
    if (spreadIndex >= spreads.length - 1) return false;
    turn("next");
    return true;
  }, [spreadIndex, spreads.length, turn]);

  const {
    playing: autoPlaying,
    toggle: toggleAuto,
    stop: stopAuto,
  } = useAutoAdvance({
    settings,
    enabled: session.pagesChapter !== null,
    onPageTurn: handleAutoPageTurn,
  });

  const { chapter } = session;
  const pageCount = chapter?.pages.length ?? 0;
  const activeSpread = spreads[spreadIndex];

  // One live region announces page position and page failures. Only the very
  // first mount is a silent baseline; a chapter change announces its first page.
  const announcedPositionRef = useRef<string | null>(null);
  const hasPositionBaselineRef = useRef(false);
  useEffect(() => {
    if (chapter === null || pageCount === 0) return;
    const key = `${chapter.id}:${page}`;
    if (announcedPositionRef.current === key) return;
    announcedPositionRef.current = key;
    if (!hasPositionBaselineRef.current) {
      hasPositionBaselineRef.current = true;
      return;
    }
    announce(formatMessage(messages.pageOf, { page: page + 1, total: pageCount }));
  }, [announce, chapter, messages.pageOf, page, pageCount]);

  // Failures are reader-wide, but only pages in the active spread (or the
  // active strip page) are visible. Prefetched/offscreen failures stay silent
  // until their page becomes active, and each chapter/page/attempt/state is
  // announced at most once while it remains failed.
  const activePageIndexes = useMemo(() => {
    if (settings.mode === "strip") return new Set([page]);
    return new Set(activeSpread === undefined ? [] : activeSpread.pages);
  }, [activeSpread, page, settings.mode]);
  const announcedFailuresRef = useRef<Set<string>>(new Set());
  const failureChapterRef = useRef<string | null>(null);
  useEffect(() => {
    const announced = announcedFailuresRef.current;
    if (chapter === null) {
      announced.clear();
      failureChapterRef.current = null;
      return;
    }
    if (failureChapterRef.current !== chapter.id) {
      announced.clear();
      failureChapterRef.current = chapter.id;
    }

    const failedKeys = new Set<string>();
    const updates: string[] = [];
    for (const [index, pageState] of assets.states) {
      if (pageState !== "error" && pageState !== "stalled") continue;
      const key = `${chapter.id}:${index}:${assets.attempts.get(index) ?? 0}:${pageState}`;
      failedKeys.add(key);
      if (!activePageIndexes.has(index) || announced.has(key)) continue;
      announced.add(key);
      updates.push(
        formatMessage(pageState === "error" ? messages.pageFailed : messages.pageStalled, {
          page: index + 1,
        }),
      );
    }

    // Drop keys for pages that left the failed state so a later transition can
    // legitimately announce again.
    for (const key of announced) {
      if (!failedKeys.has(key)) announced.delete(key);
    }

    if (updates.length > 0) announce(updates.join(" "));
  }, [
    activePageIndexes,
    announce,
    assets.attempts,
    assets.states,
    chapter,
    messages.pageFailed,
    messages.pageStalled,
  ]);

  const handleTapZone = useCallback(
    (zone: "left" | "middle" | "right", detail: number) => {
      if (zone === "middle") {
        if (detail >= 2) toggleChrome();
        return;
      }
      const forward = settings.direction === "rtl" ? zone === "left" : zone === "right";
      turn(forward ? "next" : "prev");
    },
    [settings.direction, toggleChrome, turn],
  );

  const {
    goPrev: handlePrevChapter,
    goNext: handleNextChapter,
    request: requestChapter,
    select: selectChapter,
  } = session;
  const handleEndCardPrev = useCallback(
    (ref: ChapterRef) => requestChapter(ref, "prev"),
    [requestChapter],
  );
  const handleEndCardNext = useCallback(
    (ref: ChapterRef) => requestChapter(ref, "next"),
    [requestChapter],
  );
  const handleChapterSelect = useCallback(
    (ref: ChapterRef) => {
      selectChapter(ref);
      closePanel();
    },
    [closePanel, selectChapter],
  );

  const progressPageStarts = useMemo(
    () => buildProgressSegments(spreads).map((segment) => segment.pageStart),
    [spreads],
  );
  const handleProgressJump = useCallback(
    (index: number) => {
      const pageIndex = settings.mode === "strip" ? progressPageStarts[index] : undefined;
      jumpToSpread(index);
      if (pageIndex === undefined) return;
      stripRef.current?.scrollToPage(pageIndex);
    },
    [jumpToSpread, progressPageStarts, settings.mode],
  );

  const theme = props.theme ?? "dark";
  const slots = props.slots;
  const hasHeader = slots?.header !== undefined && slots?.header !== null;
  const hasComments = slots?.comments !== undefined && slots?.comments !== null;

  const { exitFullscreen, toggleFullscreen } = viewport;
  const handleAction = useCallback(
    (action: ReaderAction, meta: { repeat: boolean }) => {
      switch (action.type) {
        case "prevPage":
          turn("prev");
          break;
        case "nextPage":
          turn("next");
          break;
        case "scroll":
          stripRef.current?.scrollStep(action.direction, meta.repeat);
          break;
        case "jump":
          stripRef.current?.jumpEdge(action.to);
          break;
        case "prevChapter":
          handlePrevChapter();
          break;
        case "nextChapter":
          handleNextChapter();
          break;
        case "toggleOffset":
          updateSettings({ offsetDoublePage: !settings.offsetDoublePage });
          break;
        case "toggleChrome":
          toggleChrome();
          break;
        case "escape":
          // Escape leaves this reader's fullscreen first; a second press
          // closes the panel. Host fullscreen is left to the host.
          if (exitFullscreen()) break;
          closePanel();
          break;
        case "close":
          closePanel();
          break;
        case "openPanel":
          // The comments panel is host-driven; without a slot there is nothing
          // to show, so the shortcut is inert.
          if (action.panel === "comments" && !hasComments) break;
          openPanel(action.panel);
          break;
        case "fullscreen":
          toggleFullscreen();
          break;
        case "toggleAuto":
          toggleAuto();
          break;
      }
    },
    [
      closePanel,
      exitFullscreen,
      handleNextChapter,
      handlePrevChapter,
      hasComments,
      openPanel,
      settings.offsetDoublePage,
      toggleAuto,
      toggleChrome,
      toggleFullscreen,
      turn,
      updateSettings,
    ],
  );

  const keyContext: KeyContext = {
    mode: settings.mode,
    direction: settings.direction,
    // Docked chrome is not modal: shortcuts stay live while it is visible.
    panel,
    escapeEnabled: viewport.fullscreen,
  };
  useKeyboard({
    context: keyContext,
    onAction: handleAction,
    targetOwnsNavigation: isProgressTrack,
  });

  const className = ["kx-reader", props.className].filter(Boolean).join(" ");
  const style = { ...readerCssVars(settings, {}), ...props.style };

  const panelContent =
    panel === "settings" ? (
      <LazyPanel
        layerRef={panelLayerRef}
        label={messages.settings}
        closeLabel={messages.close}
        onClose={closePanel}
      >
        <LazySettingsPanel
          settings={settings}
          device={device}
          caps={caps}
          messages={messages}
          labels={props.labels?.settings}
          onChange={updateSettings}
          onClose={closePanel}
          rotationError={viewport.rotationError}
        />
      </LazyPanel>
    ) : panel === "chapters" ? (
      <LazyPanel
        layerRef={panelLayerRef}
        label={messages.chapters}
        closeLabel={messages.close}
        onClose={closePanel}
      >
        <LazyChapterPanel
          refs={session.list}
          currentId={session.activeChapterId}
          loading={session.listLoading}
          messages={messages}
          onSelect={handleChapterSelect}
          onClose={closePanel}
        />
      </LazyPanel>
    ) : panel === "comments" && hasComments ? (
      <div className="kx-panel" role="dialog" aria-modal="true" aria-label={messages.comments}>
        <div className="kx-panel__header">
          <h2 className="kx-panel__title">{messages.comments}</h2>
          <button
            type="button"
            className="kx-icon-button"
            aria-label={messages.close}
            onClick={closePanel}
          >
            <CloseIcon />
          </button>
        </div>
        <div className="kx-panel__body">{slots?.comments ?? null}</div>
      </div>
    ) : panel === "shortcuts" ? (
      <LazyPanel
        layerRef={panelLayerRef}
        label={messages.help}
        closeLabel={messages.close}
        onClose={closePanel}
      >
        <LazyShortcutsSheet
          messages={messages}
          labels={props.labels?.shortcuts}
          hiddenRows={hasComments ? undefined : ["open-comments"]}
          onClose={closePanel}
        />
      </LazyPanel>
    ) : null;

  return (
    // The public contract requires a .kx-reader div with role="region".
    <div
      ref={rootRef}
      className={className}
      style={style}
      data-theme={theme}
      data-mode={settings.mode}
      data-direction={settings.direction}
      data-progress={settings.progressBar}
      data-chrome={chromeVisible ? "visible" : "hidden"}
      data-panel={panel ?? undefined}
      data-fullscreen={viewport.fullscreen ? "true" : undefined}
      data-fullscreen-fallback={viewport.fallbackFullscreen ? "true" : undefined}
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      role="region"
      tabIndex={-1}
      aria-label={messages.readerRegion}
      aria-busy={session.loading}
    >
      {announcer}
      <div className="kx-stage">
        {session.error !== null ? (
          <div className="kx-error" role="alert">
            <p className="kx-error__message">{session.error.message}</p>
            <button type="button" className="kx-button kx-button--primary" onClick={session.retry}>
              {messages.retry}
            </button>
          </div>
        ) : (
          <>
            {session.loading ? (
              <p className="kx-reader__loading" role="status">
                {messages.loading}
              </p>
            ) : null}

            {session.pagesChapter !== null ? (
              settings.mode === "strip" ? (
                <LazySlot>
                  <LazyStripView
                    ref={stripRef}
                    chapter={session.pagesChapter}
                    page={page}
                    settings={settings}
                    messages={messages}
                    assets={assets}
                    prefersReducedMotion={prefersReducedMotion}
                    autoPlaying={autoPlaying}
                    onAutoStop={stopAuto}
                    onToggleChrome={toggleChrome}
                    onVisiblePage={reportVisiblePage}
                  />
                </LazySlot>
              ) : (
                <PagedView
                  chapter={session.pagesChapter}
                  spreads={spreads}
                  spreadIndex={spreadIndex}
                  settings={settings}
                  messages={messages}
                  mountWindow={props.mountWindow ?? 2}
                  assets={assets}
                  onSwipe={turn}
                  animateTurns={settings.pageTurnAnimation && !prefersReducedMotion}
                  onTapZone={handleTapZone}
                />
              )
            ) : null}

            {session.readyChapter !== null && session.pagesChapter === null
              ? (slots?.empty ?? <p className="kx-reader__empty">{messages.emptyChapter}</p>)
              : null}

            {session.waitingForTransfer ? (
              <TransferBanner transfer={chapter?.transfer} messages={messages} />
            ) : null}

            {session.pagesChapter !== null && endCardOpen && spreadIndex === spreads.length - 1 ? (
              <LazySlot>
                {/* Closing the card steps back from the virtual end step. */}
                <LazyEndCard
                  chapter={session.pagesChapter}
                  currentPage={pageCount - 1}
                  pageCount={pageCount}
                  messages={messages}
                  onPrev={handleEndCardPrev}
                  onNext={handleEndCardNext}
                  onDismiss={() => turn("prev")}
                  endCard={slots?.endCard}
                />
              </LazySlot>
            ) : null}
          </>
        )}
      </div>

      {/* The progress track lives outside Chrome so auto-hiding the header and
          toolbar never hides the reader's position and jump control. */}
      <LazySlot>
        <LazyProgressBar
          position={settings.progressBar}
          spreadCount={spreads.length}
          pageStarts={progressPageStarts}
          currentSpread={spreadIndex}
          direction={settings.direction}
          onJump={handleProgressJump}
          onScrubEnd={focusReaderRoot}
          messages={messages}
        />
      </LazySlot>

      <Chrome
        visible={chromeVisible}
        header={slots?.header}
        toolbar={
          <LazySlot>
            <LazyToolbarRail
              className={hasHeader ? "kx-toolbar-rail--below-header" : undefined}
              messages={messages}
              onHome={props.onHome}
              homeHref={props.homeHref}
              onBook={props.onBook}
              bookHref={props.bookHref}
              onOpen={openPanel}
              showComments={hasComments}
              onFullscreen={toggleFullscreen}
              fullscreen={viewport.fullscreen}
              playing={autoPlaying}
              onTogglePlay={toggleAuto}
              extra={slots?.toolbarExtra}
            />
          </LazySlot>
        }
      >
        {chapter !== null || session.loading ? (
          <LazySlot>
            <LazyChapterSelector
              label={session.label}
              loading={session.showSpinner}
              onPrev={session.prevChapter === null ? undefined : handlePrevChapter}
              onNext={session.nextChapter === null ? undefined : handleNextChapter}
              onOpenChapters={() => openPanel("chapters")}
              belowHeader={hasHeader}
              messages={messages}
            />
          </LazySlot>
        ) : null}
        {panelOpen ? (
          <div className="kx-panel-layer" ref={panelLayerRef} tabIndex={-1}>
            <div className="kx-scrim" role="presentation" aria-hidden="true" onClick={closePanel} />
            {panelContent}
          </div>
        ) : null}
      </Chrome>
    </div>
  );
}

export default Reader;
