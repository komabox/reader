// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { stripPageIndex } from "./stripDom";

const NO_MOUNTED_PAGES: ReadonlySet<number> = new Set();

function updateIndexSet(
  current: Set<number>,
  items: Iterable<number>,
  mode: "add" | "delete" | "retain",
): Set<number> {
  let next: Set<number> | null = null;
  if (mode === "retain") {
    const valid = items instanceof Set ? items : new Set(items);
    for (const index of current) {
      if (valid.has(index)) continue;
      next ??= new Set(current);
      next.delete(index);
    }
    return next ?? current;
  }
  for (const index of items) {
    if (mode === "add" ? current.has(index) : !current.has(index)) continue;
    next ??= new Set(current);
    if (mode === "add") next.add(index);
    else next.delete(index);
  }
  return next ?? current;
}

/** Options for {@link useStripMountedPages}. */
export interface UseStripMountedPagesOptions {
  scrollRef: RefObject<HTMLElement | null>;
  chapterId: string;
  pageCount: number;
  /**
   * Forward an observer-reported topmost visible page; returns `false` when
   * positioning is suppressing visibility updates during a width resize.
   */
  reportVisiblePage: (page: number) => boolean;
}

/** Mounted 0-based page indexes for the active strip chapter. */
export interface StripMountedPages {
  /** Indexes safe to mount for the current render; hidden during a chapter swap. */
  mounted: ReadonlySet<number>;
}

/**
 * Own the strip's load/visibility/retain IntersectionObservers and the
 * mounted-page set, resetting atomically when the chapter changes.
 */
export function useStripMountedPages({
  scrollRef,
  chapterId,
  pageCount,
  reportVisiblePage,
}: UseStripMountedPagesOptions): StripMountedPages {
  const [mounted, setMounted] = useState<Set<number>>(() => new Set());
  const chapterIdRef = useRef(chapterId);

  const visibleMounted = chapterIdRef.current === chapterId ? mounted : NO_MOUNTED_PAGES;

  useEffect(() => {
    const root = scrollRef.current;
    if (root === null || typeof IntersectionObserver === "undefined") return undefined;

    const elements = Array.from(root.querySelectorAll<HTMLElement>(".kx-strip-page"));
    const validIndices = new Set<number>();
    for (const element of elements) {
      const index = stripPageIndex(element);
      if (index !== null) validIndices.add(index);
    }

    if (chapterIdRef.current !== chapterId) {
      // A real chapter change invalidates every previously mounted page.
      chapterIdRef.current = chapterId;
      setMounted(new Set());
    } else {
      // Same chapter with a changed page count: keep mounted pages, drop only
      // indexes that no longer exist instead of remounting the whole strip.
      setMounted((previous) => updateIndexSet(previous, validIndices, "retain"));
    }

    const visible = new Set<number>();
    let lastVisible: number | null = null;

    const loadObserver = new IntersectionObserver(
      (entries) => {
        const entering: number[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = stripPageIndex(entry.target);
          if (index !== null && !entering.includes(index)) entering.push(index);
        }
        if (entering.length === 0) return;
        setMounted((previous) => updateIndexSet(previous, entering, "add"));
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
          const index = stripPageIndex(entry.target);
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
        if (reportVisiblePage(topmost)) lastVisible = topmost;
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
          const index = stripPageIndex(entry.target);
          if (index !== null) leaving.push(index);
        }
        if (leaving.length === 0) return;
        setMounted((previous) => updateIndexSet(previous, leaving, "delete"));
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
  }, [chapterId, pageCount, reportVisiblePage, scrollRef]);

  return { mounted: visibleMounted };
}
