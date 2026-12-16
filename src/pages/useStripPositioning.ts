// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { centerPageInStrip, pageIndexAtViewportCenter, startPageAtTop } from "./stripDom";

// Layout timing only matters in the browser; this avoids React's SSR warning.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Width re-anchoring settle window in milliseconds. */
const RESIZE_SUPPRESS_MS = 160;

/** Options for {@link useStripPositioning}. */
export interface UseStripPositioningOptions {
  scrollRef: RefObject<HTMLElement | null>;
  chapterId: string;
  /** 0-based reading page used for initial positioning and external jumps. */
  page: number;
  stripWidth: number;
  onVisiblePage: (page: number) => void;
}

/** Strip scroll positioning state shared with observation and commands. */
export interface StripPositioning {
  /** Jump a 0-based page to the top of the strip and seed observer bookkeeping. */
  scrollToPage: (pageIndex: number) => void;
  /**
   * Record and forward an observer-reported visible page unless a width resize
   * is currently settling. Returns `true` when accepted.
   */
  reportVisiblePage: (pageIndex: number) => boolean;
}

/**
 * Own strip page positioning, viewport-center anchor sampling,
 * observer-baseline coordination, and width-change re-anchoring.
 */
export function useStripPositioning({
  scrollRef,
  chapterId,
  page,
  stripWidth,
  onVisiblePage,
}: UseStripPositioningOptions): StripPositioning {
  const visiblePageRef = useRef<number | null>(null);
  const positionedChapterRef = useRef<string | null>(null);
  // The image the reader is actually looking at, sampled at the viewport
  // center. Kept separate from the observer's topmost page so width changes can
  // hold one image steady even when several pages fit on screen.
  const anchorRef = useRef<number | null>(null);
  // Observer reports during a width adjustment are the previous page peeking in
  // above the centered one, so ignore them until the resize settles.
  const suppressedRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousStripWidthRef = useRef(stripWidth);
  const onVisiblePageRef = useRef(onVisiblePage);
  onVisiblePageRef.current = onVisiblePage;

  const scrollToPage = useCallback(
    (pageIndex: number) => {
      const container = scrollRef.current;
      if (container === null) return;
      // Seed the observer baseline before the jump so the positioning effect
      // does not fire a second instant scroll when `page` commits.
      visiblePageRef.current = pageIndex;
      startPageAtTop(container, pageIndex);
    },
    [scrollRef],
  );

  const reportVisiblePage = useCallback((pageIndex: number): boolean => {
    if (suppressedRef.current) return false;
    // Update the observer baseline before notifying the host so the resulting
    // `page` prop commit never triggers `startPageAtTop` during natural scroll.
    visiblePageRef.current = pageIndex;
    onVisiblePageRef.current(pageIndex);
    return true;
  }, []);

  // Position the strip for a controlled page, `initialPage`, or a chapter
  // change. Observer-driven updates already set `visiblePageRef` via
  // `reportVisiblePage`, so scrolling never fights the update it caused.
  useEffect(() => {
    const chapterChanged = positionedChapterRef.current !== chapterId;
    if (!chapterChanged && visiblePageRef.current === page) return;
    const container = scrollRef.current;
    if (container === null || !startPageAtTop(container, page)) return;

    positionedChapterRef.current = chapterId;
    visiblePageRef.current = page;
    if (chapterChanged) anchorRef.current = page;
  }, [chapterId, page, scrollRef]);

  // Sample the page under the viewport center as the user scrolls, so a later
  // width change can hold that image steady instead of the topmost page.
  useEffect(() => {
    const container = scrollRef.current;
    if (container === null) return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const anchor = pageIndexAtViewportCenter(container);
      if (anchor !== null) anchorRef.current = anchor;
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
  }, [chapterId, scrollRef]);

  // React re-lays out the strip when the width setting changes; re-anchor on the
  // image sampled before the resize so observer updates cannot drift the view.
  useIsomorphicLayoutEffect(() => {
    const previousWidth = previousStripWidthRef.current;
    previousStripWidthRef.current = stripWidth;
    if (previousWidth === stripWidth) return;
    const container = scrollRef.current;
    if (container === null) return;
    const sameChapter = positionedChapterRef.current === chapterId;
    const anchor =
      (sameChapter ? anchorRef.current : null) ??
      pageIndexAtViewportCenter(container) ??
      (sameChapter ? visiblePageRef.current : null) ??
      page;
    if (!centerPageInStrip(container, anchor)) return;

    // Keep the reader's page on the image we just centered, not on the page
    // that happens to peek in above it, and ignore the observer until the
    // resize has settled.
    anchorRef.current = anchor;
    if (visiblePageRef.current !== anchor) {
      visiblePageRef.current = anchor;
      onVisiblePageRef.current(anchor);
    }
    suppressedRef.current = true;
    if (suppressTimerRef.current !== null) clearTimeout(suppressTimerRef.current);
    suppressTimerRef.current = setTimeout(() => {
      suppressedRef.current = false;
      suppressTimerRef.current = null;
    }, RESIZE_SUPPRESS_MS);
  }, [chapterId, page, scrollRef, stripWidth]);

  useEffect(
    () => () => {
      if (suppressTimerRef.current !== null) clearTimeout(suppressTimerRef.current);
    },
    [],
  );

  return { scrollToPage, reportVisiblePage };
}
