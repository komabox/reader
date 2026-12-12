// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chrome } from "../chrome/Chrome";
import { TransferBanner } from "../chrome/TransferBanner";
import { ProgressBar } from "../controls/ProgressBar";
import { SettingsPanel } from "../controls/SettingsPanel";
import { ToolbarRail } from "../controls/ToolbarRail";
import { readerCssVars } from "../layout/cssVars";
import { buildProgressSegments } from "../layout/progress";
import type { KeyContext, ReaderAction } from "../navigation/keys";
import { useKeyboard } from "../navigation/useKeyboard";
import { useSwipe } from "../navigation/useSwipe";
import { PagedView } from "../pages/PagedView";
import { StripView } from "../pages/StripView";
import type { ReaderMessages, SettingsCaps } from "../settings/types";
import type { ReaderPage, ReaderProps } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { usePlaceholderPoll } from "./usePlaceholderPoll";
import { useReaderState } from "./useReaderState";

async function fetchPageBlob(url: string, init: { signal: AbortSignal }): Promise<Blob> {
  const response = await fetch(url, { signal: init.signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch page (${response.status})`);
  }
  return response.blob();
}

/**
 * Top-level reader shell: loads the chapter, derives spreads, tracks page
 * loading and placeholder transfers, and renders the paged view.
 *
 * Chapter and page can be controlled (`chapterId` / `page`) or uncontrolled
 * (`initialChapterId` / `initialPage`). Settings follow D11 precedence:
 * controlled `settings` > stored settings > `defaultSettings` layered over
 * device defaults. Supplying `settings` disables persistence.
 *
 * @example
 * ```tsx
 * import { Reader } from "@erid3/komabox-reader";
 * import "@erid3/komabox-reader/styles.css";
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
  const state = useReaderState(props, messages);
  const {
    chapter,
    chapterId,
    chapterError,
    loading,
    device,
    settings,
    updateSettings,
    spreadIndex,
    spreads,
    pageStates,
    attempts,
    chromeVisible,
    toggleChrome,
    panel,
    openPanel,
    closePanel,
    jumpToSpread,
    turn,
    retryChapter,
    replaceChapter,
    onPageLoad,
    onPageError,
    onPageRetry,
    onPageStart,
    onVisiblePage,
  } = state;

  const [caps, setCaps] = useState<SettingsCaps>({
    rotationLock: false,
    coarsePointer: false,
  });

  // Capability detection lives in an effect so SSR never touches browser
  // globals; the panel appears with conservative defaults on the first paint.
  useEffect(() => {
    const orientation = typeof screen === "undefined" ? undefined : screen.orientation;
    const rotationLock =
      typeof (orientation as { lock?: unknown } | undefined)?.lock === "function";
    const coarsePointer =
      device === "phone" ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(pointer: coarse)").matches);
    setCaps({ rotationLock, coarsePointer });
  }, [device]);

  usePlaceholderPoll({
    chapter,
    chapterId,
    refreshChapter: props.source.refreshChapter,
    intervalMs: props.pollIntervalMs ?? 2500,
    onUpdate: replaceChapter,
  });

  // Keep callbacks stable when a host passes an inline source object; the ref
  // always points at the latest source without feeding identity churn into the
  // paged view's load effects.
  const sourceRef = useRef(props.source);
  sourceRef.current = props.source;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const resolveUrl = useCallback(
    (page: ReaderPage) =>
      page.url ?? (chapter === null ? "" : sourceRef.current.resolvePageUrl(page, chapter)),
    [chapter],
  );

  const fetchPage = useCallback((url: string, init: { signal: AbortSignal }) => {
    const source = sourceRef.current;
    if (source.fetchPage !== undefined) return source.fetchPage(url, init);
    return fetchPageBlob(url, init);
  }, []);

  const handleSwipe = useCallback(
    (direction: "prev" | "next") => {
      if (settings.mode === "strip" || !settings.swipeToTurnPages) return;
      turn(direction);
    },
    [settings.mode, settings.swipeToTurnPages, turn],
  );

  const handleTapZone = useCallback(
    (zone: "left" | "middle" | "right", detail: number) => {
      if (zone === "middle") {
        if (detail >= 2) openPanel("rail");
        else toggleChrome();
        return;
      }
      const forward = settings.direction === "rtl" ? zone === "left" : zone === "right";
      turn(forward ? "next" : "prev");
    },
    [openPanel, settings.direction, toggleChrome, turn],
  );

  const theme = props.theme ?? "dark";
  const prevChapter = chapter?.prev ?? null;
  const nextChapter = chapter?.next ?? null;
  const handlePrevChapter = useCallback(() => {
    if (prevChapter === null) return;
    props.onChapterRequest?.(prevChapter, "prev");
  }, [prevChapter, props.onChapterRequest]);
  const handleNextChapter = useCallback(() => {
    if (nextChapter === null) return;
    props.onChapterRequest?.(nextChapter, "next");
  }, [nextChapter, props.onChapterRequest]);

  const scrollStrip = useCallback(
    (direction: "up" | "down", repeat: boolean) => {
      const container = scrollRef.current;
      if (container === null) return;
      const amount =
        settings.scrollStep.unit === "percent"
          ? (container.clientHeight * settings.scrollStep.percent) / 100
          : settings.scrollStep.pixels;
      // A held key should track the scrollbar immediately; a single press can
      // animate according to the reader's scroll style.
      const behavior: ScrollBehavior =
        repeat || settings.scrollStyle === "instant" ? "auto" : "smooth";
      const top = container.scrollTop + (direction === "down" ? amount : -amount);
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top, behavior });
        return;
      }
      container.scrollTop = top;
    },
    [settings.scrollStep, settings.scrollStyle],
  );

  const jumpStripTo = useCallback(
    (to: "start" | "end") => {
      const container = scrollRef.current;
      if (container === null) return;
      const behavior: ScrollBehavior = settings.scrollStyle === "smooth" ? "smooth" : "auto";
      const top = to === "start" ? 0 : container.scrollHeight;
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top, behavior });
        return;
      }
      container.scrollTop = top;
    },
    [settings.scrollStyle],
  );
  const progressPageStarts = useMemo(
    () => buildProgressSegments(spreads).map((segment) => segment.pageStart),
    [spreads],
  );
  const handleProgressJump = useCallback(
    (index: number) => {
      jumpToSpread(index);
      if (settings.mode !== "strip") return;
      const pageIndex = progressPageStarts[index];
      const container = scrollRef.current;
      if (pageIndex === undefined || container === null) return;
      const pageElement = container.querySelector<HTMLElement>(
        `.kx-strip-page[data-page="${pageIndex + 1}"]`,
      );
      if (pageElement === null) return;
      const behavior: ScrollBehavior = settings.scrollStyle === "smooth" ? "smooth" : "auto";
      if (typeof pageElement.scrollIntoView === "function") {
        pageElement.scrollIntoView({ behavior, block: "start" });
        return;
      }
      if (typeof container.scrollTo === "function") {
        const top =
          pageElement.getBoundingClientRect().top -
          container.getBoundingClientRect().top +
          container.scrollTop;
        container.scrollTo({ top, behavior });
      }
    },
    [jumpToSpread, progressPageStarts, settings.mode, settings.scrollStyle],
  );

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
          scrollStrip(action.direction, meta.repeat);
          break;
        case "jump":
          jumpStripTo(action.to);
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
          closePanel();
          break;
        case "openPanel":
          openPanel(action.panel);
          break;
        case "toggleAuto":
        case "fullscreen":
          // Wired by later tasks (auto-scroll and fullscreen).
          break;
      }
    },
    [
      closePanel,
      handleNextChapter,
      handlePrevChapter,
      jumpStripTo,
      openPanel,
      scrollStrip,
      settings.offsetDoublePage,
      toggleChrome,
      turn,
      updateSettings,
    ],
  );

  const keyContext: KeyContext = {
    mode: settings.mode,
    direction: settings.direction,
    panelOpen: panel !== null,
  };
  useKeyboard({ context: keyContext, onAction: handleAction });
  const pointerHandlers = useSwipe({
    enabled: settings.mode !== "strip" && settings.swipeToTurnPages,
    direction: settings.direction,
    onSwipe: handleSwipe,
    onTapZone: handleTapZone,
  });

  const waitingForTransfer = chapter !== null && chapter.ready === false;
  const chapterReady = chapter !== null && chapter.ready !== false;
  const hasPages = chapter !== null && chapter.pages.length > 0;
  const className = ["kx-reader", props.className].filter(Boolean).join(" ");
  const style = { ...readerCssVars(settings, {}), ...props.style };

  return (
    // biome-ignore lint/a11y/useSemanticElements: the public contract requires a .kx-reader div with role="region".
    <div
      className={className}
      style={style}
      data-theme={theme}
      data-mode={settings.mode}
      data-direction={settings.direction}
      data-chrome={chromeVisible ? "visible" : "hidden"}
      data-panel={panel ?? undefined}
      role="region"
      aria-label={messages.readerRegion}
      aria-busy={loading}
    >
      <div className="kx-stage">
        {chapterError === null ? null : (
          <div className="kx-error" role="alert">
            <p className="kx-error__message">{chapterError.message}</p>
            <button type="button" className="kx-button kx-button--primary" onClick={retryChapter}>
              {messages.retry}
            </button>
          </div>
        )}

        {chapterError === null && chapterReady && hasPages && chapter !== null ? (
          settings.mode === "strip" ? (
            <StripView
              chapter={chapter}
              pages={chapter.pages}
              settings={settings}
              messages={messages}
              pageStates={pageStates}
              attempts={attempts}
              onVisiblePage={onVisiblePage}
              onPageLoad={onPageLoad}
              onPageError={onPageError}
              onPageRetry={onPageRetry}
              onPageStart={onPageStart}
              resolveUrl={resolveUrl}
              fetchPage={fetchPage}
              scrollRef={scrollRef}
            />
          ) : (
            <PagedView
              chapter={chapter}
              spreads={spreads}
              spreadIndex={spreadIndex}
              settings={settings}
              messages={messages}
              mountWindow={props.mountWindow ?? 2}
              pageStates={pageStates}
              attempts={attempts}
              onPageLoad={onPageLoad}
              onPageError={onPageError}
              onPageRetry={onPageRetry}
              onPageStart={onPageStart}
              resolveUrl={resolveUrl}
              fetchPage={fetchPage}
              onSwipe={handleSwipe}
              swipeEnabled={settings.swipeToTurnPages}
              onTapZone={handleTapZone}
              pointerHandlers={pointerHandlers}
              ownGestures={false}
            />
          )
        ) : null}

        {chapterError === null && chapterReady && !hasPages
          ? (props.slots?.empty ?? <p className="kx-reader__empty">{messages.emptyChapter}</p>)
          : null}

        {chapterError === null && waitingForTransfer ? (
          <TransferBanner transfer={chapter.transfer} messages={messages} />
        ) : null}
      </div>

      <Chrome
        visible={chromeVisible}
        header={props.slots?.header}
        progress={
          <ProgressBar
            position={settings.progressBar}
            spreadCount={spreads.length}
            pageStarts={progressPageStarts}
            currentSpread={spreadIndex}
            direction={settings.direction}
            onJump={handleProgressJump}
            messages={messages}
          />
        }
        toolbar={
          panel === "rail" ? (
            <ToolbarRail
              messages={messages}
              onOpen={openPanel}
              onPrevChapter={handlePrevChapter}
              onNextChapter={handleNextChapter}
              disabled={{
                prevChapter: prevChapter === null,
                nextChapter: nextChapter === null,
                fullscreen: true,
              }}
              extra={props.slots?.toolbarExtra}
            />
          ) : undefined
        }
      >
        {panel === "settings" ? (
          <SettingsPanel
            settings={settings}
            device={device}
            caps={caps}
            messages={messages}
            onChange={updateSettings}
            onClose={closePanel}
          />
        ) : null}
      </Chrome>
    </div>
  );
}

export default Reader;
