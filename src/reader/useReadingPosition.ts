// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildSpreads,
  isLandscapePage,
  readingPageForSpread,
  spreadIndexForPage,
} from "../layout/spreads";
import type { PageSize, Spread } from "../layout/spreads";
import type { ReaderSettings } from "../settings/types";
import type { ReaderChapter, ReaderPage } from "../types";

const EMPTY_PAGES: ReaderPage[] = [];

function readingPageAt(spreads: Spread[], pageIndex: number): number {
  if (spreads.length === 0) return pageIndex;
  const found = spreadIndexForPage(spreads, pageIndex);
  const index = Math.max(0, Math.min(found, spreads.length - 1));
  const spread = spreads[index];
  return spread === undefined ? pageIndex : readingPageForSpread(spread);
}

interface InternalPageState {
  page: number;
  chapterId: string | null;
  ready: boolean;
}

/** Options for {@link useReadingPosition}. */
export interface UseReadingPositionOptions {
  chapter: ReaderChapter | null;
  /** Controlled 0-based page prop, when driven by the host. */
  page?: number | undefined;
  /** Initial 0-based page for uncontrolled readers. */
  initialPage?: number | undefined;
  settings: Pick<ReaderSettings, "mode" | "direction" | "offsetDoublePage">;
  /** Decoded intrinsic sizes per 0-based page index for landscape detection. */
  sizes: ReadonlyMap<number, PageSize>;
  onPageChange?: ((page: number, chapter: ReaderChapter) => void) | undefined;
}

/** Reading position and spread navigation state returned by {@link useReadingPosition}. */
export interface ReadingPosition {
  /** Clamped 0-based active page index. */
  page: number;
  /** Active spread index in `spreads`. */
  spreadIndex: number;
  /** Visual-order spreads for the active chapter and layout settings. */
  spreads: Spread[];
  /** Whether the virtual end-of-chapter card step is currently open. */
  endCardOpen: boolean;
  jumpToSpread: (target: number) => void;
  turn: (direction: "prev" | "next") => void;
  /** Report a visible page from the strip layout's viewport observer. */
  reportVisiblePage: (pageIndex: number) => void;
}

/**
 * Own reading position, spread derivation (preserving spread list identity
 * across non-regrouping size reports), end-card stepping, and controlled vs.
 * uncontrolled `onPageChange` deduplication.
 */
export function useReadingPosition({
  chapter,
  page: controlledPage,
  initialPage,
  settings,
  sizes,
  onPageChange,
}: UseReadingPositionOptions): ReadingPosition {
  const [internal, setInternal] = useState<InternalPageState>(() => ({
    page: Math.max(0, initialPage ?? 0),
    chapterId: null,
    ready: false,
  }));

  // Reset uncontrolled page to 0 when switching to a different chapter or when
  // a placeholder chapter becomes ready, while preserving `initialPage` for the
  // very first loaded chapter. Adjusting state during render avoids a stale
  // commit frame on the previous chapter's page index.
  let activeInternal = internal;
  if (chapter !== null) {
    const nextReady = chapter.ready !== false;
    if (internal.chapterId === null) {
      activeInternal = { page: internal.page, chapterId: chapter.id, ready: nextReady };
      setInternal(activeInternal);
    } else if (internal.chapterId !== chapter.id || (!internal.ready && nextReady)) {
      activeInternal = {
        page: controlledPage === undefined ? 0 : internal.page,
        chapterId: chapter.id,
        ready: nextReady,
      };
      setInternal(activeInternal);
    }
  }

  useEffect(() => {
    if (controlledPage !== undefined) {
      const next = Math.max(0, controlledPage);
      setInternal((previous) => (previous.page === next ? previous : { ...previous, page: next }));
    }
  }, [controlledPage]);

  const pagePropRef = useRef(controlledPage);
  pagePropRef.current = controlledPage;
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;
  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;
  const lastEmittedRef = useRef<{ chapterId: string; page: number } | null>(null);
  const lastActivePageRef = useRef<string | null>(null);

  const emitPage = useCallback((activeChapter: ReaderChapter, readingPage: number) => {
    lastEmittedRef.current = { chapterId: activeChapter.id, page: readingPage };
    onPageChangeRef.current?.(readingPage, activeChapter);
  }, []);

  const pages = chapter?.pages ?? EMPTY_PAGES;
  const pageCount = pages.length;

  const landscapePages = useMemo(() => {
    const result = new Set<number>();
    for (const pageItem of pages) {
      if (isLandscapePage(pageItem, sizes.get(pageItem.index))) {
        result.add(pageItem.index);
      }
    }
    return result;
  }, [pages, sizes]);

  // Measured sizes rebuild the landscape set identity on every report. Track
  // its contents so an unchanged grouping keeps the same spread list identity
  // and PagedView does not cancel an in-flight turn for a measurement.
  const landscapeKey = [...landscapePages].join();
  const spreads = useMemo(
    () =>
      buildSpreads({
        pageCount,
        mode: settings.mode === "strip" ? "single" : settings.mode,
        direction: settings.direction,
        offsetDoublePage: settings.offsetDoublePage,
        landscapePages,
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- landscapeKey tracks landscapePages.
    [pageCount, settings.mode, settings.direction, settings.offsetDoublePage, landscapeKey],
  );

  // Controlled page changes apply immediately; the effect above keeps internal
  // state in sync for when the prop becomes uncontrolled.
  const activePage = controlledPage !== undefined ? controlledPage : activeInternal.page;
  const clampedPage = pageCount === 0 ? 0 : Math.min(Math.max(activePage, 0), pageCount - 1);
  const foundSpread = spreadIndexForPage(spreads, clampedPage);
  const spreadIndex =
    spreads.length === 0 ? 0 : Math.max(0, Math.min(foundSpread, spreads.length - 1));
  const currentSpread = spreads[spreadIndex];
  const currentReadingPage =
    currentSpread === undefined ? clampedPage : readingPageForSpread(currentSpread);
  const internalPage =
    pageCount === 0 ? 0 : Math.min(Math.max(activeInternal.page, 0), pageCount - 1);
  const internalReadingPage = readingPageAt(spreads, internalPage);

  const [endCardOpen, setEndCardOpen] = useState(false);
  const chapterKey = chapter?.id ?? null;

  const jumpToSpread = useCallback(
    (target: number) => {
      if (spreads.length === 0) return;
      const index = Math.max(0, Math.min(spreads.length - 1, target));
      const targetSpread = spreads[index];
      if (targetSpread === undefined) return;
      const nextPage = readingPageForSpread(targetSpread);
      if (nextPage === currentReadingPage) return;
      setInternal((previous) => ({ ...previous, page: nextPage }));
      // A controlled page prop will not react to internal state, so emit the
      // intended page now and seed the baseline. The centralized effect below
      // skips the stale render until the prop catches up, avoiding a duplicate.
      if (pagePropRef.current === undefined) return;
      const activeChapter = chapterRef.current;
      if (activeChapter === null) return;
      emitPage(activeChapter, nextPage);
    },
    [spreads, currentReadingPage, emitPage],
  );

  const turn = useCallback(
    (direction: "prev" | "next") => {
      if (spreads.length === 0) return;
      // The end card is a virtual step after the final spread: forward from the
      // last spread opens it, and back returns to that spread.
      if (endCardOpen && spreadIndex === spreads.length - 1) {
        if (direction === "prev") setEndCardOpen(false);
        return;
      }
      if (direction === "next" && spreadIndex === spreads.length - 1) {
        setEndCardOpen(true);
        return;
      }
      const delta = direction === "next" ? 1 : -1;
      jumpToSpread(spreadIndex + delta);
    },
    [endCardOpen, jumpToSpread, spreadIndex, spreads.length],
  );

  // Changing chapter, reading page or leaving the final spread dismisses the
  // card. Index shifts from measured regroupings alone leave it open.
  const atLastSpread = spreads.length > 0 && spreadIndex === spreads.length - 1;
  useEffect(() => {
    setEndCardOpen(false);
  }, [chapterKey, currentReadingPage, atLastSpread]);

  // Emit for every actual reading-page change (turn, chapter/placeholder reset,
  // or controlled page update) while skipping the initial mount. Comparing
  // against the last reading page also suppresses chapter-transfer rerenders.
  useEffect(() => {
    if (chapter === null) return;
    const activeKey = `${chapter.id}:${clampedPage}`;
    const previous = lastEmittedRef.current;
    if (
      previous !== null &&
      previous.chapterId === chapter.id &&
      previous.page === currentReadingPage
    ) {
      lastActivePageRef.current = activeKey;
      return;
    }
    if (
      previous !== null &&
      pagePropRef.current !== undefined &&
      previous.chapterId === chapter.id &&
      previous.page === internalReadingPage
    ) {
      // Controlled gesture emission is ahead of the page prop; wait for it.
      return;
    }
    const regrouped =
      previous !== null &&
      previous.chapterId === chapter.id &&
      lastActivePageRef.current === activeKey;
    lastEmittedRef.current = { chapterId: chapter.id, page: currentReadingPage };
    lastActivePageRef.current = activeKey;
    if (previous === null || regrouped) return;
    onPageChangeRef.current?.(currentReadingPage, chapter);
  }, [chapter, clampedPage, currentReadingPage, internalReadingPage]);

  // Strip mode reports the topmost visible page as the reader scrolls. Update
  // the internal page so the centralized effect emits for uncontrolled readers;
  // when `page` is controlled, emit the target directly and seed the baseline so
  // the stale prop does not emit a second time before it catches up.
  const reportVisiblePage = useCallback(
    (pageIndex: number) => {
      if (pageCount === 0) return;
      const nextPage = Math.max(0, Math.min(pageIndex, pageCount - 1));
      setInternal((previous) => ({ ...previous, page: nextPage }));
      if (pagePropRef.current === undefined) return;
      const activeChapter = chapterRef.current;
      if (activeChapter === null) return;
      const nextReading = readingPageAt(spreads, nextPage);
      const previous = lastEmittedRef.current;
      // No baseline yet means the initial chapter load has not emitted; stay
      // silent. Otherwise compare against the last emitted page rather than the
      // current controlled prop, so scrolling back to a stale controlled page
      // still reports the change.
      if (previous === null) return;
      if (previous.chapterId === activeChapter.id && previous.page === nextReading) {
        return;
      }
      emitPage(activeChapter, nextReading);
    },
    [emitPage, pageCount, spreads],
  );

  return {
    page: clampedPage,
    spreadIndex,
    spreads,
    endCardOpen,
    jumpToSpread,
    turn,
    reportVisiblePage,
  };
}
