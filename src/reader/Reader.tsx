// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { stepSize } from "../auto/autoAdvance";
import { useAutoAdvance } from "../auto/useAutoAdvance";
import { Chrome } from "../chrome/Chrome";
import { TransferBanner } from "../chrome/TransferBanner";
import { CloseIcon } from "../controls/CloseIcon";
import { readerCssVars } from "../layout/cssVars";
import { buildProgressSegments } from "../layout/progress";
import type { KeyContext, ReaderAction } from "../navigation/keys";
import { useKeyboard } from "../navigation/useKeyboard";
import { useSwipe } from "../navigation/useSwipe";
import { PagedView } from "../pages/PagedView";
import type { ReaderMessages, SettingsCaps } from "../settings/types";
import type { ChapterRef, ReaderPage, ReaderProps } from "../types";
import { useAnnouncer } from "../util/a11y";
import { useFocusTrap } from "../util/focusTrap";
import { exitFullscreen, requestFullscreen } from "../util/fullscreen";
import { DEFAULT_MESSAGES, formatMessage } from "../util/i18n";
import { usePrefersReducedMotion } from "../util/reducedMotion";
import { requestRotationLock, unlockRotation } from "../util/rotationLock";
import { ChunkErrorBoundary, LazyPanel } from "./PanelBoundary";
import { usePlaceholderPoll } from "./usePlaceholderPoll";
import { useReaderState } from "./useReaderState";

// Layout timing only matters in the browser; this avoids React's SSR warning.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

async function fetchPageBlob(url: string, init: { signal: AbortSignal }): Promise<Blob> {
  const response = await fetch(url, { signal: init.signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch page (${response.status})`);
  }
  return response.blob();
}

// The observer reports the topmost visible page, which can be the previous page
// once the strip is narrow enough to show more than one. Width changes should
// anchor on the page filling the viewport center instead.
function pageIndexAtViewportCenter(container: HTMLElement): number | null {
  const center = container.scrollTop + container.clientHeight / 2;
  let nearestIndex: number | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const element of container.querySelectorAll<HTMLElement>(".kx-strip-page")) {
    const page = Number(element.dataset.page);
    if (!Number.isInteger(page) || page <= 0) continue;
    const index = page - 1;
    const top = element.offsetTop;
    const bottom = top + element.offsetHeight;
    if (center >= top && center <= bottom) return index;
    const distance = center < top ? top - center : center - bottom;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  }
  return nearestIndex;
}

// Fullscreen is document-wide, so a host video or another reader can own it.
// Only this reader's root (or a descendant the browser promoted) counts here.
function isReaderFullscreen(root: HTMLElement | null): boolean {
  if (root === null || typeof document === "undefined") return false;
  const element = document.fullscreenElement;
  if (element === null || element === undefined) return false;
  return element === root || root.contains(element);
}

function chapterLabelFor(chapter: ChapterRef, messages: ReaderMessages): string {
  if (chapter.name !== undefined && chapter.name.length > 0) {
    if (chapter.number !== undefined && String(chapter.number).length > 0) {
      return formatMessage(messages.chapterLabel, {
        number: String(chapter.number),
        name: chapter.name,
      });
    }
    return chapter.name;
  }
  return chapter.number !== undefined ? String(chapter.number) : chapter.id;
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
  const state = useReaderState(props, messages);
  const {
    chapter,
    chapterId,
    chapterError,
    loading,
    device,
    settings,
    updateSettings,
    page,
    spreadIndex,
    spreads,
    pageStates,
    attempts,
    chromeVisible,
    toggleChrome,
    panel,
    openPanel,
    closePanel,
    endCardOpen,
    jumpToSpread,
    turn,
    retryChapter,
    replaceChapter,
    onPageLoad,
    onPageError,
    onPageRetry,
    onPageStart,
    onSize,
    sizes,
    onVisiblePage,
  } = state;

  const [announce, announcer] = useAnnouncer();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [caps, setCaps] = useState<SettingsCaps>({
    rotationLock: false,
    coarsePointer: false,
  });
  const [chapterList, setChapterList] = useState<ChapterRef[]>([]);
  const [chapterListLoading, setChapterListLoading] = useState(false);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const fullscreen = nativeFullscreen || fallbackFullscreen;
  const [rotationError, setRotationError] = useState<string | null>(null);
  // The strip layout arrives as a lazy chunk, so its scroll-positioning effects
  // have to wait until the `.kx-strip` container actually exists.
  const [stripReady, setStripReady] = useState(false);
  const handleStripReady = useCallback(() => setStripReady(true), []);

  useEffect(() => {
    if (settings.mode !== "strip") setStripReady(false);
  }, [settings.mode]);

  // The reader root is the fullscreen target; the layer wraps every modal panel
  // so one focus trap and one scrim serve settings, chapters, comments and
  // shortcuts.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelLayerRef = useRef<HTMLDivElement | null>(null);
  const panelOpen = panel !== null;
  const rotationMessageRef = useRef(messages.rotationLockFailed);
  rotationMessageRef.current = messages.rotationLockFailed;
  const rotationEnabled = settings.lockRotation && caps.rotationLock;
  const rotationWasEnabledRef = useRef(false);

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

  useFocusTrap(panelLayerRef, panelOpen, rootRef);

  // Fullscreen state mirrors the browser rather than only our own request, so
  // Escape and the rail icon stay correct when the host or browser changes it.
  // A host video or another reader using fullscreen does not count for us.
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const sync = () => {
      const active = isReaderFullscreen(rootRef.current);
      setNativeFullscreen(active);
      if (active) setFallbackFullscreen(false);
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  // D12: locking rotation is a two-step request (fullscreen first on browsers
  // that require it). Failures keep the setting on but surface inline. Leaving
  // fullscreen, turning the setting off, or unmounting releases the lock; a
  // later fullscreen entry re-applies it.
  useEffect(() => {
    const wasEnabled = rotationWasEnabledRef.current;
    rotationWasEnabledRef.current = rotationEnabled;

    if (!rotationEnabled) {
      setRotationError(null);
      if (wasEnabled) unlockRotation();
      return undefined;
    }

    let cancelled = false;
    const lock = async () => {
      const orientation = typeof screen === "undefined" ? undefined : screen.orientation;
      const mode =
        orientation?.type !== undefined && orientation.type.length > 0
          ? orientation.type
          : "portrait";
      const result = await requestRotationLock(mode);
      if (cancelled) return;
      setRotationError(result.ok ? null : `${rotationMessageRef.current}: ${result.reason}`);
    };

    if (!fullscreen) {
      // Releasing on exit is deliberate: Escape must be able to leave
      // fullscreen without immediately locking and re-entering it.
      unlockRotation();
      if (wasEnabled) {
        setRotationError(null);
        return undefined;
      }
      const enterAndLock = async () => {
        if (rootRef.current !== null) await requestFullscreen(rootRef.current);
        if (cancelled) return;
        // When fullscreen was accepted the branch below owns the lock, so the
        // request is not issued twice.
        if (isReaderFullscreen(rootRef.current)) return;
        await lock();
      };
      void enterAndLock();
      return () => {
        cancelled = true;
        unlockRotation();
      };
    }

    void lock();
    return () => {
      cancelled = true;
      unlockRotation();
    };
  }, [fullscreen, rotationEnabled]);

  usePlaceholderPoll({
    chapter,
    chapterId,
    refreshChapter: props.source.refreshChapter?.bind(props.source),
    intervalMs: props.pollIntervalMs ?? 2500,
    onUpdate: replaceChapter,
  });

  // Keep callbacks stable when a host passes an inline source object; the ref
  // always points at the latest source without feeding identity churn into the
  // paged view's load effects.
  const sourceRef = useRef(props.source);
  sourceRef.current = props.source;
  const requestedChapterRef = useRef<ChapterRef | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const visiblePageRef = useRef<number | null>(null);
  const stripScrollChapterRef = useRef<string | null>(null);
  // The image the reader is actually looking at, sampled at the viewport
  // center. Kept separate from the observer's topmost page so width changes can
  // hold one image steady even when several pages fit on screen.
  const stripAnchorRef = useRef<number | null>(null);
  // Observer reports during a width adjustment are the previous page peeking in
  // above the centered one, so ignore them until the resize settles.
  const suppressVisiblePageRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track the page the strip observer actually reports separately from the
  // reader's current page, so controlled/initial page changes can reposition
  // the strip without fighting every same-page observer update.
  const handleVisiblePage = (pageIndex: number) => {
    if (suppressVisiblePageRef.current) return;
    visiblePageRef.current = pageIndex;
    onVisiblePage(pageIndex);
  };

  const readyChapter = chapter !== null && chapter.ready !== false ? chapter : null;
  const pagesChapter = readyChapter !== null && readyChapter.pages.length > 0 ? readyChapter : null;

  // Auto-advance never turns past the final spread; returning false lets the
  // hook stop itself instead of looping on the end of a chapter.
  const handleAutoPageTurn = useCallback(() => {
    if (spreads.length === 0) return false;
    if (spreadIndex >= spreads.length - 1) return false;
    turn("next");
    return true;
  }, [spreadIndex, spreads.length, turn]);

  const { playing: autoPlaying, toggle: toggleAuto } = useAutoAdvance({
    settings,
    scrollRef,
    enabled: pagesChapter !== null,
    onPageTurn: handleAutoPageTurn,
  });

  const pageCount = chapter?.pages.length ?? 0;
  const activeSpread = spreads[spreadIndex];
  const activeChapterId = chapter?.id ?? chapterId;

  // One live region announces page position and page failures. Only the very
  // first mount is a silent baseline; a chapter change announces its first page.
  const announcedPositionRef = useRef<string | null>(null);
  const hasPositionBaselineRef = useRef(false);
  useEffect(() => {
    if (chapter === null || pageCount === 0) return;
    const position = `${chapter.id}:${page}`;
    if (announcedPositionRef.current === position) return;
    announcedPositionRef.current = position;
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
      // Page states from the previous chapter can still be in this snapshot;
      // wait for the tracker reset before announcing anything for the new one.
      announced.clear();
      failureChapterRef.current = chapter.id;
      return;
    }

    const failedKeys = new Set<string>();
    const updates: string[] = [];
    for (const [index, pageState] of pageStates) {
      if (pageState !== "error" && pageState !== "stalled") continue;
      const key = `${chapter.id}:${index}:${attempts.get(index) ?? 0}:${pageState}`;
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
    attempts,
    chapter,
    messages.pageFailed,
    messages.pageStalled,
    pageStates,
  ]);

  // Load the chapter list when the panel opens and refresh it when the host
  // changes chapters while it stays open. Requests abort on close or change.
  // chapterId intentionally refreshes the list while the panel stays open.
  useEffect(() => {
    if (panel !== "chapters") return undefined;
    const source = sourceRef.current;
    const load = source.loadChapterList?.bind(source);
    if (load === undefined) {
      setChapterList([]);
      setChapterListLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setChapterList([]);
    setChapterListLoading(true);
    const settle = (refs: ChapterRef[]) => {
      if (controller.signal.aborted) return;
      setChapterList(refs);
      setChapterListLoading(false);
    };

    try {
      load(controller.signal).then(settle, () => settle([]));
    } catch {
      // A synchronously throwing source behaves like an empty list.
      settle([]);
    }

    return () => controller.abort();
  }, [panel, chapterId]);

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
      if (settings.mode === "strip") return;
      turn(direction);
    },
    [settings.mode, turn],
  );

  const handleTapZone = useCallback(
    (zone: "left" | "middle" | "right", detail: number) => {
      if (zone === "middle") {
        if (detail >= 2) toggleChrome();
        return;
      }
      // Strip mode has no page-turn tap zones; edges scroll naturally instead.
      if (settings.mode === "strip") return;
      const forward = settings.direction === "rtl" ? zone === "left" : zone === "right";
      turn(forward ? "next" : "prev");
    },
    [settings.direction, settings.mode, toggleChrome, turn],
  );

  const theme = props.theme ?? "dark";
  const onChapterRequest = props.onChapterRequest;
  const slots = props.slots;
  const hasHeader = slots?.header !== undefined && slots?.header !== null;
  const hasComments = slots?.comments !== undefined && slots?.comments !== null;
  // The rail and chapter selector are part of the visible chrome; only the
  // chrome toggle hides them, and they never pop out on their own.
  const prevChapter = chapter?.prev ?? null;
  const nextChapter = chapter?.next ?? null;
  const loadingChapter =
    loading && requestedChapterRef.current?.id === chapterId ? requestedChapterRef.current : null;
  // The selector renders while loading or after a chapter loads; keep the
  // spinner for pending loads whose target label is not known yet.
  const chapterLabel =
    chapter !== null
      ? chapterLabelFor(chapter, messages)
      : loadingChapter !== null
        ? chapterLabelFor(loadingChapter, messages)
        : messages.loading;
  const requestChapter = useCallback(
    (ref: ChapterRef, direction: "prev" | "next") => {
      requestedChapterRef.current = ref;
      onChapterRequest?.(ref, direction);
    },
    [onChapterRequest],
  );
  const handlePrevChapter = useCallback(() => {
    if (prevChapter === null) return;
    requestChapter(prevChapter, "prev");
  }, [prevChapter, requestChapter]);
  const handleNextChapter = useCallback(() => {
    if (nextChapter === null) return;
    requestChapter(nextChapter, "next");
  }, [nextChapter, requestChapter]);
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
      // Re-selecting the open chapter only closes the panel; issuing a request
      // would reload the chapter and reset the reader to its first page.
      if (ref.id === activeChapterId) {
        closePanel();
        return;
      }
      const selectedIndex = chapterList.findIndex((item) => item.id === ref.id);
      const currentIndex = chapterList.findIndex((item) => item.id === activeChapterId);
      // Unknown positions default to forward navigation.
      const direction: "prev" | "next" =
        selectedIndex === -1 || currentIndex === -1 || selectedIndex > currentIndex
          ? "next"
          : "prev";
      requestChapter(ref, direction);
      closePanel();
    },
    [activeChapterId, chapterList, closePanel, requestChapter],
  );

  const scrollStrip = useCallback(
    (direction: "up" | "down", repeat: boolean) => {
      const container = scrollRef.current;
      if (container === null) return;
      const amount = stepSize(settings, { height: container.clientHeight });
      // A held key should track the scrollbar immediately; a single press can
      // animate according to the reader's scroll style, unless motion is
      // reduced.
      const behavior: ScrollBehavior =
        repeat || prefersReducedMotion || settings.scrollStyle === "instant" ? "auto" : "smooth";
      const top = container.scrollTop + (direction === "down" ? amount : -amount);
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top, behavior });
        return;
      }
      container.scrollTop = top;
    },
    [prefersReducedMotion, settings],
  );

  const jumpStripTo = useCallback(
    (to: "start" | "end") => {
      const container = scrollRef.current;
      if (container === null) return;
      const behavior: ScrollBehavior =
        settings.scrollStyle === "smooth" && !prefersReducedMotion ? "smooth" : "auto";
      const top = to === "start" ? 0 : container.scrollHeight;
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top, behavior });
        return;
      }
      container.scrollTop = top;
    },
    [prefersReducedMotion, settings.scrollStyle],
  );

  // Start a page at the top of the strip. Returns false when the page box is
  // not mounted yet, which leaves the caller's bookkeeping untouched.
  const scrollStripPage = useCallback((pageIndex: number): boolean => {
    const container = scrollRef.current;
    if (container === null) return false;
    const target = container.querySelector<HTMLElement>(
      `.kx-strip-page[data-page="${pageIndex + 1}"]`,
    );
    if (target === null) return false;
    // The strip sets `scroll-behavior: smooth` for gesture-friendly scrolling,
    // which would also animate chapter jumps and progress clicks. Force auto
    // around these instant moves so the new page lands immediately.
    const previousScrollBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = "auto";
    try {
      if (typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "instant", block: "start" });
        return true;
      }
      container.scrollTop = target.offsetTop;
      return true;
    } finally {
      container.style.scrollBehavior = previousScrollBehavior;
    }
  }, []);
  // Keep the page being read in the middle of the viewport when the strip's
  // width changes, so a resize does not leave the reader on a different image.
  const centerStripPage = useCallback((pageIndex: number): boolean => {
    const container = scrollRef.current;
    if (container === null) return false;
    const target = container.querySelector<HTMLElement>(
      `.kx-strip-page[data-page="${pageIndex + 1}"]`,
    );
    if (target === null) return false;
    const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
    const top = target.offsetTop + target.offsetHeight / 2 - container.clientHeight / 2;
    const nextTop = Math.max(0, Math.min(maxTop, top));
    const previousScrollBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = "auto";
    try {
      if (typeof container.scrollTo === "function") {
        container.scrollTo({ top: nextTop, behavior: "instant" });
      } else {
        container.scrollTop = nextTop;
      }
    } finally {
      container.style.scrollBehavior = previousScrollBehavior;
    }
    return true;
  }, []);
  // Position the strip for a controlled page, `initialPage`, or a chapter
  // change. Observer-driven updates already set `visiblePageRef` to the page
  // they report, so scrolling never fights the same-page update it caused.
  useEffect(() => {
    if (settings.mode !== "strip") {
      stripScrollChapterRef.current = null;
      return;
    }
    if (chapter === null) return;

    const chapterChanged = stripScrollChapterRef.current !== chapter.id;
    if (!chapterChanged && visiblePageRef.current === page) return;
    if (!scrollStripPage(page)) return;

    stripScrollChapterRef.current = chapter.id;
    visiblePageRef.current = page;
  }, [chapter, page, scrollStripPage, settings.mode, stripReady]);
  // Sample the page under the viewport center as the user scrolls, so a later
  // width change can hold that image steady instead of the topmost page.
  useEffect(() => {
    if (settings.mode !== "strip" || chapter === null) {
      stripAnchorRef.current = null;
      return undefined;
    }
    const container = scrollRef.current;
    if (container === null) return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const anchor = pageIndexAtViewportCenter(container);
      if (anchor !== null) stripAnchorRef.current = anchor;
    };
    const onScroll = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(measure);
    };
    measure();
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", onScroll);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [chapter, settings.mode, stripReady]);
  // React re-lays out the strip when the width setting changes; re-anchor on the
  // image sampled before the resize so observer updates cannot drift the view.
  const previousStripWidthRef = useRef(settings.stripWidth);
  useIsomorphicLayoutEffect(() => {
    const previousWidth = previousStripWidthRef.current;
    previousStripWidthRef.current = settings.stripWidth;
    if (settings.mode !== "strip" || previousWidth === settings.stripWidth) return;
    const container = scrollRef.current;
    if (container === null) return;
    const anchor =
      stripAnchorRef.current ??
      pageIndexAtViewportCenter(container) ??
      visiblePageRef.current ??
      page;
    if (!centerStripPage(anchor)) return;

    // Keep the reader's page on the image we just centered, not on the page
    // that happens to peek in above it, and ignore the observer until the
    // resize has settled.
    stripAnchorRef.current = anchor;
    if (visiblePageRef.current !== anchor) {
      visiblePageRef.current = anchor;
      onVisiblePage(anchor);
    }
    suppressVisiblePageRef.current = true;
    if (suppressTimerRef.current !== null) clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => {
      suppressVisiblePageRef.current = false;
      suppressTimerRef.current = null;
    }, 160);
  }, [centerStripPage, onVisiblePage, page, settings.mode, settings.stripWidth]);
  useEffect(
    () => () => {
      if (suppressTimerRef.current !== null) clearTimeout(suppressTimerRef.current);
    },
    [],
  );

  const progressPageStarts = useMemo(
    () => buildProgressSegments(spreads).map((segment) => segment.pageStart),
    [spreads],
  );
  const handleProgressJump = useCallback(
    (index: number) => {
      const pageIndex = settings.mode === "strip" ? progressPageStarts[index] : undefined;
      // Seed the observer baseline before the jump so the strip-positioning
      // effect does not immediately replace this scroll with an instant one.
      if (pageIndex !== undefined) visiblePageRef.current = pageIndex;
      jumpToSpread(index);
      if (pageIndex === undefined) return;
      scrollStripPage(pageIndex);
    },
    [jumpToSpread, progressPageStarts, scrollStripPage, settings.mode],
  );

  const handleToggleFullscreen = useCallback(() => {
    void (async () => {
      if (isReaderFullscreen(rootRef.current)) {
        await exitFullscreen();
        setNativeFullscreen(isReaderFullscreen(rootRef.current));
        return;
      }
      if (fallbackFullscreen) {
        setFallbackFullscreen(false);
        return;
      }
      if (rootRef.current === null) return;
      const accepted = await requestFullscreen(rootRef.current);
      if (accepted) {
        setNativeFullscreen(isReaderFullscreen(rootRef.current));
      } else {
        // iPhone WebKit (Safari and every iOS browser) does not implement
        // Element.requestFullscreen for arbitrary elements. Fall back to a
        // fixed, viewport-filling layer so the control still does something.
        setFallbackFullscreen(true);
      }
    })();
  }, [fallbackFullscreen]);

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
          // Escape leaves this reader's fullscreen first; a second press
          // closes the panel. Host fullscreen is left to the host.
          if (isReaderFullscreen(rootRef.current)) {
            void exitFullscreen();
            break;
          }
          if (fallbackFullscreen) {
            setFallbackFullscreen(false);
            break;
          }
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
          handleToggleFullscreen();
          break;
        case "toggleAuto":
          toggleAuto();
          break;
      }
    },
    [
      closePanel,
      fallbackFullscreen,
      handleNextChapter,
      handlePrevChapter,
      handleToggleFullscreen,
      hasComments,
      jumpStripTo,
      openPanel,
      scrollStrip,
      settings.offsetDoublePage,
      toggleAuto,
      toggleChrome,
      turn,
      updateSettings,
    ],
  );

  const keyContext: KeyContext = {
    mode: settings.mode,
    direction: settings.direction,
    // Docked chrome is not modal: shortcuts stay live while it is visible.
    panel,
  };
  useKeyboard({
    context: keyContext,
    onAction: handleAction,
    escapeEnabled: fullscreen,
  });
  const pointerHandlers = useSwipe({
    enabled: settings.mode !== "strip",
    direction: settings.direction,
    onSwipe: handleSwipe,
    onTapZone: handleTapZone,
  });

  const waitingForTransfer = chapter !== null && chapter.ready === false;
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
          rotationError={rotationError}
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
          refs={chapterList}
          currentId={activeChapterId}
          loading={chapterListLoading}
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
      data-fullscreen={fullscreen ? "true" : undefined}
      data-fullscreen-fallback={fallbackFullscreen ? "true" : undefined}
      data-reduced-motion={prefersReducedMotion ? "true" : undefined}
      role="region"
      tabIndex={-1}
      aria-label={messages.readerRegion}
      aria-busy={loading}
    >
      {announcer}
      <div className="kx-stage">
        {chapterError !== null ? (
          <div className="kx-error" role="alert">
            <p className="kx-error__message">{chapterError.message}</p>
            <button type="button" className="kx-button kx-button--primary" onClick={retryChapter}>
              {messages.retry}
            </button>
          </div>
        ) : (
          <>
            {loading ? (
              <p className="kx-reader__loading" role="status">
                {messages.loading}
              </p>
            ) : null}

            {pagesChapter !== null ? (
              settings.mode === "strip" ? (
                <ChunkErrorBoundary fallback={null}>
                  <Suspense fallback={null}>
                    <LazyStripView
                      chapter={pagesChapter}
                      pages={pagesChapter.pages}
                      settings={settings}
                      messages={messages}
                      pageStates={pageStates}
                      attempts={attempts}
                      onVisiblePage={handleVisiblePage}
                      onPageLoad={onPageLoad}
                      onPageError={onPageError}
                      onPageRetry={onPageRetry}
                      onPageStart={onPageStart}
                      resolveUrl={resolveUrl}
                      fetchPage={fetchPage}
                      scrollRef={scrollRef}
                      pointerHandlers={pointerHandlers}
                      onReady={handleStripReady}
                    />
                  </Suspense>
                </ChunkErrorBoundary>
              ) : (
                <PagedView
                  chapter={pagesChapter}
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
                  sizes={sizes}
                  onSize={onSize}
                  resolveUrl={resolveUrl}
                  fetchPage={fetchPage}
                  onSwipe={handleSwipe}
                  animateTurns={settings.pageTurnAnimation && !prefersReducedMotion}
                  onTapZone={handleTapZone}
                />
              )
            ) : null}

            {readyChapter !== null && pagesChapter === null
              ? (slots?.empty ?? <p className="kx-reader__empty">{messages.emptyChapter}</p>)
              : null}

            {waitingForTransfer ? (
              <TransferBanner transfer={chapter?.transfer} messages={messages} />
            ) : null}

            {pagesChapter !== null && endCardOpen && spreadIndex === spreads.length - 1 ? (
              <Suspense fallback={null}>
                <ChunkErrorBoundary fallback={null}>
                  {/* Closing the card steps back from the virtual end step. */}
                  <LazyEndCard
                    chapter={pagesChapter}
                    currentPage={pageCount - 1}
                    pageCount={pageCount}
                    messages={messages}
                    onPrev={handleEndCardPrev}
                    onNext={handleEndCardNext}
                    onDismiss={() => turn("prev")}
                    endCard={slots?.endCard}
                  />
                </ChunkErrorBoundary>
              </Suspense>
            ) : null}
          </>
        )}
      </div>

      {/* The progress track lives outside Chrome so auto-hiding the header and
          toolbar never hides the reader's position and jump control. */}
      <ChunkErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <LazyProgressBar
            position={settings.progressBar}
            spreadCount={spreads.length}
            pageStarts={progressPageStarts}
            currentSpread={spreadIndex}
            direction={settings.direction}
            onJump={handleProgressJump}
            messages={messages}
          />
        </Suspense>
      </ChunkErrorBoundary>

      <Chrome
        visible={chromeVisible}
        header={slots?.header}
        toolbar={
          <ChunkErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <LazyToolbarRail
                className={hasHeader ? "kx-toolbar-rail--below-header" : undefined}
                messages={messages}
                onHome={props.onHome}
                homeHref={props.homeHref}
                onBook={props.onBook}
                bookHref={props.bookHref}
                onOpen={openPanel}
                showComments={hasComments}
                onFullscreen={handleToggleFullscreen}
                fullscreen={fullscreen}
                playing={autoPlaying}
                onTogglePlay={toggleAuto}
                extra={slots?.toolbarExtra}
              />
            </Suspense>
          </ChunkErrorBoundary>
        }
      >
        {chapter !== null || loading ? (
          <ChunkErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <LazyChapterSelector
                label={chapterLabel}
                loading={chapter === null && loadingChapter === null}
                onPrev={prevChapter === null ? undefined : handlePrevChapter}
                onNext={nextChapter === null ? undefined : handleNextChapter}
                onOpenChapters={() => openPanel("chapters")}
                belowHeader={hasHeader}
                messages={messages}
              />
            </Suspense>
          </ChunkErrorBoundary>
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
