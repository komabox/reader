// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { CSSProperties, MouseEvent, PointerEvent, RefObject } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { readerCssVars } from "../layout/cssVars";
import type { ReaderMessages, ReaderSettings } from "../settings/types";
import type { ReaderChapter, ReaderPage } from "../types";
import { cacheBustUrl } from "./cacheBust";
import { PageImage } from "./PageImage";
import type { PageLoadState } from "./pageState";
import { useBlobCache } from "./useBlobCache";
import type { BlobCache } from "./useBlobCache";

/**
 * Props for {@link StripView}.
 *
 * @example
 * ```tsx
 * <StripView
 *   chapter={chapter}
 *   pages={chapter.pages}
 *   settings={settings}
 *   messages={DEFAULT_MESSAGES}
 *   pageStates={states}
 *   attempts={attempts}
 *   onVisiblePage={setPage}
 *   onPageLoad={loaded}
 *   onPageError={failed}
 *   onPageRetry={retry}
 *   resolveUrl={(page) => `/pages/${page.name}`}
 *   fetchPage={(url, { signal }) => fetch(url, { signal }).then((res) => res.blob())}
 *   scrollRef={scrollRef}
 *   pointerHandlers={useSwipe({ enabled: false, direction: "ltr", onSwipe: () => {}, onTapZone: () => {} })}
 * />
 * ```
 */
export interface StripViewProps {
  chapter: ReaderChapter;
  pages: ReaderPage[];
  settings: ReaderSettings;
  messages: ReaderMessages;
  pageStates: Map<number, PageLoadState>;
  attempts: Map<number, number>;
  /** Called with the lowest reading-order page currently near the viewport. */
  onVisiblePage: (page: number) => void;
  onPageLoad: (page: number) => void;
  onPageError: (page: number) => void;
  onPageRetry: (page: number) => void;
  /** Called when a mounted page begins fetching; optional internal plumbing. */
  onPageStart?: ((page: number) => void) | undefined;
  resolveUrl: (page: ReaderPage) => string;
  fetchPage: (url: string, init: { signal: AbortSignal }) => Promise<Blob>;
  /** The `.kx-strip` scroll container; Reader owns it for now (Task 21 adds auto-scroll). */
  scrollRef: RefObject<HTMLDivElement | null>;
  /**
   * Tap/swipe handlers supplied by the Reader. Attached to `.kx-strip` so the
   * double middle tap can open the toolbar rail in strip mode.
   */
  pointerHandlers: {
    onPointerDown: (e: PointerEvent) => void;
    onPointerMove: (e: PointerEvent) => void;
    onPointerUp: (e: PointerEvent) => void;
    onPointerCancel: (e: PointerEvent) => void;
    onClick: (e: MouseEvent) => void;
  };
  /**
   * Called after the strip container mounts. The Reader uses this when the
   * layout is code-split so its scroll-positioning effects can wait for the DOM.
   */
  onReady?: (() => void) | undefined;
}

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

/** Reserve the page box before its bytes arrive so scrolling never jumps. */
function reservedAspect(page: ReaderPage): string {
  if (page.width !== undefined && page.height !== undefined && page.width > 0 && page.height > 0) {
    return `${page.width} / ${page.height}`;
  }
  return "2 / 3";
}

/**
 * Reserve layout without forcing full-strip whitespace. Original-fit pages use
 * their known intrinsic width so a small image does not sit in a wide blank box;
 * fit-width/fit-height let CSS derive the box from the strip width or viewport.
 */
function pageStyle(
  page: ReaderPage,
  fit: ReaderSettings["stripImageSize"],
  measuredAspect: string | undefined,
): CSSProperties {
  const style: CSSProperties = { aspectRatio: measuredAspect ?? reservedAspect(page) };
  if (fit === "original") {
    // Known intrinsic width caps the reserved box; dimension-less pages keep the
    // strip-width fallback so they still reserve space inside the strip.
    style.width =
      page.width !== undefined && page.width > 0 ? `${page.width}px` : "var(--kx-strip-width)";
  }
  return style;
}

const NO_MOUNTED_PAGES: ReadonlySet<number> = new Set();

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
  /** Reports the decoded image's intrinsic size for aspect correction. */
  onIntrinsicSize: (page: number, size: { width: number; height: number }) => void;
}

/**
 * One mounted strip page: resolves its blob URL, reports load/error and keeps
 * the watchdog informed while the request is in flight.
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
  onIntrinsicSize,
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
      fit={settings.stripImageSize}
      stretch={settings.stretchSmallImages}
      messages={messages}
      announce={false}
      onRetry={() => onRetry(page.index)}
      onLoad={(size) => {
        callbacksRef.current.onLoaded(page.index);
        onIntrinsicSize(page.index, size);
      }}
      onError={() => callbacksRef.current.onFailed(page.index)}
    />
  );
}

/**
 * Long-strip layout: one vertically scrolling column with a reserved box for
 * every page. An IntersectionObserver rooted at the scroll container mounts
 * page images within 2500px and a second one keeps them until 6000px, so a
 * chapter never fetches every page up front but keeps nearby pages ready.
 */
export function StripView({
  chapter,
  pages,
  settings,
  messages,
  pageStates,
  attempts,
  onVisiblePage,
  onPageLoad,
  onPageError,
  onPageRetry,
  onPageStart,
  resolveUrl,
  fetchPage,
  scrollRef,
  pointerHandlers,
  onReady,
}: StripViewProps) {
  const { getOrLoad, peek } = useBlobCache();
  const [mounted, setMounted] = useState<Set<number>>(() => new Set());
  // Decoded sizes correct the 2:3 placeholder for sources without metadata.
  const [measuredAspects, setMeasuredAspects] = useState<Map<string, string>>(() => new Map());
  const onVisiblePageRef = useRef(onVisiblePage);
  onVisiblePageRef.current = onVisiblePage;
  const chapterIdRef = useRef(chapter.id);

  // The container is in the DOM by the time effects run, so the Reader can now
  // position and observe it even when this layout loaded from a lazy chunk.
  useEffect(() => {
    onReady?.();
  }, [onReady]);

  const handleIntrinsicSize = useCallback(
    (pageIndex: number, size: { width: number; height: number }) => {
      if (!(size.width > 0) || !(size.height > 0)) return;
      const key = `${chapter.id}:${pageIndex}`;
      const aspect = `${size.width} / ${size.height}`;
      setMeasuredAspects((previous) =>
        previous.get(key) === aspect ? previous : new Map(previous).set(key, aspect),
      );
    },
    [chapter.id],
  );

  const pageCount = pages.length;
  // While a chapter swap is awaiting its effect, hide the previous chapter's
  // mounted indexes so new pages cannot briefly mount (and fetch) against them.
  const visibleMounted = chapterIdRef.current === chapter.id ? mounted : NO_MOUNTED_PAGES;

  // Re-observe when the chapter or page count changes.
  useEffect(() => {
    const root = scrollRef.current;
    if (root === null || typeof IntersectionObserver === "undefined") return undefined;

    const indexOf = (target: Element): number | null => {
      if (!(target instanceof HTMLElement)) return null;
      const page = Number(target.dataset.page);
      return Number.isInteger(page) && page > 0 ? page - 1 : null;
    };

    const elements = Array.from(root.querySelectorAll<HTMLElement>(".kx-strip-page"));
    const validIndices = new Set<number>();
    for (const element of elements) {
      const index = indexOf(element);
      if (index !== null) validIndices.add(index);
    }

    if (chapterIdRef.current !== chapter.id) {
      // A real chapter change invalidates every previously mounted page.
      chapterIdRef.current = chapter.id;
      setMounted(new Set());
      setMeasuredAspects(new Map());
    } else {
      // Same chapter with a changed page count: keep mounted pages, drop only
      // indexes that no longer exist instead of remounting the whole strip.
      setMounted((previous) => {
        let next: Set<number> | null = null;
        for (const index of previous) {
          if (validIndices.has(index)) continue;
          next ??= new Set(previous);
          next.delete(index);
        }
        return next ?? previous;
      });
    }

    const visible = new Set<number>();
    let lastVisible: number | null = null;

    const loadObserver = new IntersectionObserver(
      (entries) => {
        const entering: number[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = indexOf(entry.target);
          if (index !== null && !entering.includes(index)) entering.push(index);
        }
        if (entering.length === 0) return;
        setMounted((previous) => {
          let next: Set<number> | null = null;
          for (const index of entering) {
            if (previous.has(index)) continue;
            next ??= new Set(previous);
            next.add(index);
          }
          return next ?? previous;
        });
      },
      { root, rootMargin: "2500px 0px" },
    );

    // Visibility tracking uses the real viewport (minus a 1px top band), not
    // the prefetch margin: a page 2000px above the viewport is mounted but must
    // never be reported as the current page. The inset ignores the sub-pixel
    // sliver of the previous page left by scroll-position rounding when a jump
    // aligns the target page with the top edge; otherwise that sliver wins the
    // topmost-page check and overwrites the page the reader just jumped to.
    const visibleObserver = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const index = indexOf(entry.target);
          if (index === null) continue;
          if (entry.isIntersecting) {
            if (!visible.has(index)) {
              visible.add(index);
              changed = true;
            }
          } else if (visible.delete(index)) {
            changed = true;
          }
        }
        if (!changed || visible.size === 0) return;
        const topmost = Math.min(...visible);
        if (topmost === lastVisible) return;
        lastVisible = topmost;
        onVisiblePageRef.current(topmost);
      },
      { root, rootMargin: "-1px 0px 0px 0px" },
    );

    // The retain observer only unmounts pages that leave 6000px; hysteresis
    // keeps already-mounted pages alive while scrolling inside the band.
    const retainObserver = new IntersectionObserver(
      (entries) => {
        const leaving: number[] = [];
        for (const entry of entries) {
          if (entry.isIntersecting) continue;
          const index = indexOf(entry.target);
          if (index !== null) leaving.push(index);
        }
        if (leaving.length === 0) return;
        setMounted((previous) => {
          let next: Set<number> | null = null;
          for (const index of leaving) {
            if (!previous.has(index)) continue;
            next ??= new Set(previous);
            next.delete(index);
          }
          return next ?? previous;
        });
      },
      { root, rootMargin: "6000px 0px" },
    );

    for (const element of elements) {
      loadObserver.observe(element);
      visibleObserver.observe(element);
      retainObserver.observe(element);
    }

    return () => {
      loadObserver.disconnect();
      visibleObserver.disconnect();
      retainObserver.disconnect();
    };
  }, [chapter.id, pageCount, scrollRef]);

  return (
    <div
      ref={scrollRef}
      className="kx-strip"
      data-scroll-style={settings.scrollStyle}
      style={readerCssVars(settings, {})}
      {...pointerHandlers}
    >
      {pages.map((page) => (
        <div
          key={`${chapter.id}:${page.index}`}
          className="kx-strip-page"
          data-page={page.index + 1}
          data-fit={settings.stripImageSize}
          data-stretch={settings.stretchSmallImages}
          style={pageStyle(
            page,
            settings.stripImageSize,
            measuredAspects.get(`${chapter.id}:${page.index}`),
          )}
        >
          {visibleMounted.has(page.index) ? (
            <MountedPage
              page={page}
              pageState={pageStates.get(page.index)}
              settings={settings}
              messages={messages}
              url={cacheBustUrl(resolveUrl(page), attempts.get(page.index) ?? 0)}
              getOrLoad={getOrLoad}
              peek={peek}
              fetchPage={fetchPage}
              onLoaded={onPageLoad}
              onFailed={onPageError}
              onRetry={onPageRetry}
              onStart={onPageStart}
              onIntrinsicSize={handleIntrinsicSize}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default StripView;
