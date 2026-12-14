// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { MouseEvent, PointerEvent } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { readerCssVars } from "../layout/cssVars";
import type { Spread } from "../layout/spreads";
import { resolveSwipe, tapZone } from "../navigation/swipe";
import type { ReaderMessages, ReaderSettings } from "../settings/types";
import type { ReaderChapter, ReaderPage } from "../types";
import { cacheBustUrl } from "./cacheBust";
import { PageImage } from "./PageImage";
import type { PageLoadState } from "./pageState";
import { useBlobCache } from "./useBlobCache";
import type { BlobCache } from "./useBlobCache";

/**
 * Props for {@link PagedView}.
 *
 * @example
 * ```tsx
 * <PagedView
 *   chapter={chapter}
 *   spreads={spreads}
 *   spreadIndex={page}
 *   settings={settings}
 *   messages={DEFAULT_MESSAGES}
 *   mountWindow={2}
 *   pageStates={states}
 *   attempts={attempts}
 *   onPageLoad={loaded}
 *   onPageError={failed}
 *   onPageRetry={retry}
 *   resolveUrl={(page) => `/pages/${page.name}`}
 *   fetchPage={(url, { signal }) => fetch(url, { signal }).then((res) => res.blob())}
 *   onSwipe={turn}
 *   onTapZone={tap}
 *   pointerHandlers={pointerHandlers}
 * />
 * ```
 */
export interface PagedViewProps {
  chapter: ReaderChapter;
  spreads: Spread[];
  spreadIndex: number;
  settings: ReaderSettings;
  messages: ReaderMessages;
  mountWindow: number;
  /** Whether adjacent spread changes animate with a horizontal slide. */
  animateTurns: boolean;
  pageStates: Map<number, PageLoadState>;
  attempts: Map<number, number>;
  onPageLoad: (page: number) => void;
  onPageError: (page: number) => void;
  onPageRetry: (page: number) => void;
  /** Called when a mounted page begins fetching; optional internal plumbing. */
  onPageStart?: ((page: number) => void) | undefined;
  resolveUrl: (page: ReaderPage) => string;
  fetchPage: (url: string, init: { signal: AbortSignal }) => Promise<Blob>;
  onSwipe: (dir: "prev" | "next") => void;
  onTapZone: (zone: "left" | "middle" | "right", detail: number) => void;
  /** Pointer handlers are supplied by the Reader (wired in Task 17). */
  pointerHandlers: {
    onPointerDown: (e: PointerEvent) => void;
    onPointerMove: (e: PointerEvent) => void;
    onPointerUp: (e: PointerEvent) => void;
    onPointerCancel: (e: PointerEvent) => void;
    onClick: (e: MouseEvent) => void;
  };
  /**
   * Whether this view wires its own tap/swipe handling. Set `false` when the
   * Reader owns gestures and supplies `pointerHandlers`; defaults to `true` so
   * PagedView stays usable on its own.
   */
  ownGestures?: boolean | undefined;
}

interface PointerSession {
  pointerId: number;
  x: number;
  y: number;
  startedAt: number;
}

/** Must match the slide duration in `paged.css`. */
const TURN_ANIMATION_MS = 240;

function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError";
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

interface MountedPageProps {
  page: ReaderPage;
  pageState: PageLoadState | undefined;
  settings: ReaderSettings;
  messages: ReaderMessages;
  url: string;
  getOrLoad: BlobCache["getOrLoad"];
  peek: BlobCache["peek"];
  fetchPage: (url: string, init: { signal: AbortSignal }) => Promise<Blob>;
  onLoaded: (page: number) => void;
  onFailed: (page: number) => void;
  onRetry: (page: number) => void;
  onStart: ((page: number) => void) | undefined;
}

/**
 * One mounted page: resolves its blob URL, reports load/error, and falls back
 * to a `loading` state while the request is in flight.
 */
function MountedPage({
  page,
  pageState,
  settings,
  messages,
  url,
  getOrLoad,
  peek,
  fetchPage,
  onLoaded,
  onFailed,
  onRetry,
  onStart,
}: MountedPageProps) {
  const [src, setSrc] = useState<string | null>(() => peek(url) ?? null);
  const callbacksRef = useRef({ onLoaded, onFailed });
  callbacksRef.current = { onLoaded, onFailed };
  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  useEffect(() => {
    const cached = peek(url);
    setSrc(cached ?? null);
    onStartRef.current?.(page.index);

    const controller = new AbortController();
    let cancelled = false;
    let retried = false;

    const load = () => {
      void getOrLoad(url, (target) => fetchPageRef.current(target, { signal: controller.signal }))
        .then((objectUrl) => {
          if (!cancelled) setSrc(objectUrl);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          if (isAbortError(error)) {
            // A sibling effect (StrictMode remount or cache clear) aborted the
            // shared promise; retry once with this effect's live signal.
            if (controller.signal.aborted || retried) return;
            retried = true;
            load();
            return;
          }
          callbacksRef.current.onFailed(page.index);
        });
    };
    load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [url, getOrLoad, peek, page.index]);

  const state: PageLoadState = pageState ?? (src === null ? "loading" : "loaded");

  return (
    <PageImage
      src={src}
      state={state}
      alt={page.name}
      pageNumber={page.index + 1}
      fit={settings.pagedImageSize}
      stretch={settings.stretchSmallImages}
      messages={messages}
      announce={false}
      onRetry={() => onRetry(page.index)}
      onLoad={() => callbacksRef.current.onLoaded(page.index)}
      onError={() => callbacksRef.current.onFailed(page.index)}
    />
  );
}

/**
 * Paged layout: renders the current spread plus a window of neighbours so page
 * turns stay instant, preloads the adjacent spread, and maps pointer gestures
 * to swipe and tap-zone callbacks.
 *
 * Spreads arrive in visual order (RTL pages already reversed), so this
 * component never reorders pages itself.
 */
export function PagedView({
  chapter,
  spreads,
  spreadIndex,
  settings,
  messages,
  mountWindow,
  animateTurns,
  pageStates,
  attempts,
  onPageLoad,
  onPageError,
  onPageRetry,
  onPageStart,
  resolveUrl,
  fetchPage,
  onSwipe,
  onTapZone,
  pointerHandlers,
  ownGestures = true,
}: PagedViewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<PointerSession | null>(null);
  const didSwipeRef = useRef(false);
  const prefetchedRef = useRef(new Set<string>());
  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  const { getOrLoad, peek } = useBlobCache();
  const [pageAspect, setPageAspect] = useState<number | null>(null);
  const [slideFrom, setSlideFrom] = useState<number | null>(null);
  const previousSpreadRef = useRef(spreadIndex);

  // Animate only adjacent turns. Jumps (progress seek, chapter change, layout
  // change) stay instant so the stage never slides across unseen spreads.
  useLayoutEffect(() => {
    const from = previousSpreadRef.current;
    previousSpreadRef.current = spreadIndex;
    if (!animateTurns || Math.abs(spreadIndex - from) !== 1) {
      setSlideFrom(null);
      return undefined;
    }

    setSlideFrom(from);
    const timer = setTimeout(() => setSlideFrom(null), TURN_ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [animateTurns, spreadIndex]);

  const applyAspect = useCallback((img: HTMLImageElement | null) => {
    if (img === null || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
    const aspect = Math.round((img.naturalWidth / img.naturalHeight) * 1000) / 1000;
    setPageAspect((previous) => (previous === aspect ? previous : aspect));
  }, []);

  const currentSpread = spreads[spreadIndex];

  const handleLoaded = useCallback(
    (page: number) => {
      onPageLoad(page);
      if (currentSpread === undefined || !currentSpread.pages.includes(page)) return;
      const img = stageRef.current?.querySelector<HTMLImageElement>(
        `.kx-page[data-page="${page + 1}"] img`,
      );
      applyAspect(img ?? null);
    },
    [onPageLoad, currentSpread, applyAspect],
  );

  const handleFailed = useCallback((page: number) => onPageError(page), [onPageError]);
  const handleRetry = useCallback((page: number) => onPageRetry(page), [onPageRetry]);

  // Prefetch the adjacent spreads. These loads are intentionally not aborted on
  // cleanup: the shared blob-cache promise may already serve a mounted page.
  // A requested-key set keeps a failed prefetch from being retried every time
  // an unrelated dependency (attempts map, callbacks) changes identity.
  useEffect(() => {
    const signal = new AbortController().signal;
    for (const index of [spreadIndex - 1, spreadIndex + 1]) {
      const spread = spreads[index];
      if (spread === undefined) continue;
      for (const pageIndex of spread.pages) {
        const page = chapter.pages[pageIndex];
        if (page === undefined) continue;
        const attempt = attempts.get(pageIndex) ?? 0;
        const key = `${chapter.id}:${index}:${pageIndex}:${attempt}`;
        if (prefetchedRef.current.has(key)) continue;
        prefetchedRef.current.add(key);
        const url = cacheBustUrl(resolveUrl(page), attempt);
        if (peek(url) !== undefined) continue;
        void getOrLoad(url, (target) => fetchPageRef.current(target, { signal })).catch(
          () => undefined,
        );
      }
    }
  }, [chapter, spreads, spreadIndex, resolveUrl, attempts, getOrLoad, peek]);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      const spread = spreads[spreadIndex];
      if (spread === undefined) return;
      for (const page of spread.pages) {
        const img = stage.querySelector<HTMLImageElement>(`.kx-page[data-page="${page + 1}"] img`);
        if (img !== null) {
          applyAspect(img);
          return;
        }
      }
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [spreads, spreadIndex, applyAspect]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    didSwipeRef.current = false;
    if (event.button === 0) {
      pointerRef.current = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startedAt: performance.now(),
      };
    }
    pointerHandlers.onPointerDown(event);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    pointerHandlers.onPointerMove(event);
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerRef.current;
    if (start !== null && start.pointerId === event.pointerId) {
      pointerRef.current = null;
      const direction = resolveSwipe({
        dx: event.clientX - start.x,
        dy: event.clientY - start.y,
        durationMs: performance.now() - start.startedAt,
        direction: settings.direction,
      });
      if (direction !== null) {
        didSwipeRef.current = true;
        onSwipe(direction);
      }
    }
    pointerHandlers.onPointerUp(event);
  };

  const handlePointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    pointerRef.current = null;
    didSwipeRef.current = false;
    pointerHandlers.onPointerCancel(event);
  };

  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    const wasSwipe = didSwipeRef.current;
    didSwipeRef.current = false;
    const rect = stageRef.current?.getBoundingClientRect();
    const target = event.target;
    const fromButton = target instanceof Element && target.closest("button") !== null;
    if (!wasSwipe && !fromButton && rect !== undefined) {
      onTapZone(tapZone(event.clientX - rect.left, rect.width), event.detail);
    }
    pointerHandlers.onClick(event);
  };

  const mountedSpreads: number[] = [];
  if (spreads.length > 0) {
    const first = Math.max(0, spreadIndex - mountWindow);
    const last = Math.min(spreads.length - 1, spreadIndex + mountWindow);
    for (let index = first; index <= last; index += 1) mountedSpreads.push(index);
  }
  // The outgoing spread may sit outside the mount window; keep it rendered for
  // the length of the slide so there is something to animate away.
  if (slideFrom !== null && !mountedSpreads.includes(slideFrom)) {
    mountedSpreads.push(slideFrom);
  }

  // When the Reader owns gestures it supplies finalized pointer handlers; the
  // internal swipe/tap layer is skipped so a page turn never fires twice.
  const gestureHandlers = ownGestures
    ? {
        onPointerDown: handlePointerDown,
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerCancel,
        onClick: handleClick,
      }
    : pointerHandlers;

  return (
    <div
      ref={stageRef}
      className="kx-paged"
      style={readerCssVars(settings, pageAspect === null ? {} : { pageAspect })}
      {...gestureHandlers}
    >
      {mountedSpreads.map((index) => {
        const spread = spreads[index];
        if (spread === undefined) return null;
        const active = index === spreadIndex;
        return (
          <div
            key={`${chapter.id}:${index}`}
            className="kx-spread"
            data-spread={index}
            data-active={active}
            data-transition={
              index === slideFrom ? (spreadIndex > slideFrom ? "out-next" : "out-prev") : undefined
            }
            aria-hidden={!active}
          >
            {spread.pages.map((pageIndex) => {
              const page = chapter.pages[pageIndex];
              if (page === undefined) return null;
              return (
                <MountedPage
                  key={`${chapter.id}:${pageIndex}`}
                  page={page}
                  pageState={pageStates.get(pageIndex)}
                  settings={settings}
                  messages={messages}
                  url={cacheBustUrl(resolveUrl(page), attempts.get(pageIndex) ?? 0)}
                  getOrLoad={getOrLoad}
                  peek={peek}
                  fetchPage={fetchPage}
                  onLoaded={handleLoaded}
                  onFailed={handleFailed}
                  onRetry={handleRetry}
                  onStart={onPageStart}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
