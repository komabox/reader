// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PageSize } from "../layout/spreads";
import type { ReaderMessages } from "../settings/types";
import type { ReaderChapter, ReaderError, ReaderPage, ReaderSource } from "../types";
import { formatMessage } from "../util/i18n";
import { useDocumentVisibility, useOnlineStatus } from "../util/visibility";
import { cacheBustUrl } from "./cacheBust";
import { PageLoadTracker } from "./pageState";
import type { PageLoadState } from "./pageState";
import { useBlobCache } from "./useBlobCache";

const DEFAULT_WATCHDOG_MS = 10_000;
const WATCHDOG_TICK_MS = 1000;

async function fetchPageBlob(url: string, init: { signal: AbortSignal }): Promise<Blob> {
  const response = await fetch(url, { signal: init.signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch page (${response.status})`);
  }
  return response.blob();
}

/**
 * Shared page-asset pipeline owned above the paged/strip layout switch.
 *
 * Encapsulates blob caching (surviving paged↔strip mode switches), cache-busted
 * retry attempts, stall/error state tracking, visibility pause/resume, online
 * reconnect retries, background prefetching, and decoded intrinsic page sizes.
 */
export interface PageAssetController {
  /** Load state per 0-based page index for the active chapter. */
  readonly states: ReadonlyMap<number, PageLoadState>;
  /** Retry attempt count per 0-based page index for the active chapter. */
  readonly attempts: ReadonlyMap<number, number>;
  /** Decoded intrinsic dimensions per 0-based page index for the active chapter. */
  readonly sizes: ReadonlyMap<number, PageSize>;
  /** Resolve the cache-busted URL for a page's current retry attempt. */
  urlFor: (page: ReaderPage) => string;
  /** Synchronous lookup of a ready object URL for `url`, if cached. */
  peek: (url: string) => string | undefined;
  /** Fetch (or reuse an in-flight/cached) page blob as an object URL. */
  load: (url: string, signal: AbortSignal) => Promise<string>;
  /** Best-effort background preload for nearby pages without aborting shared loads. */
  prefetch: (chapterId: string, pages: readonly ReaderPage[]) => void;
  /** Arm the stall watchdog when a mounted page begins fetching. */
  markStart: (pageIndex: number) => void;
  /** Record a loaded image and its decoded intrinsic size. */
  markLoaded: (chapterId: string, pageIndex: number, size: PageSize) => void;
  /** Record a fetch or decode failure (stalls if offline, errors otherwise). */
  markFailed: (chapterId: string, pageIndex: number) => void;
  /** Trigger a cache-busted retry for a failed or stalled page. */
  retry: (pageIndex: number) => void;
}

/** Options for {@link usePageAssets}. */
export interface UsePageAssetsOptions {
  /** Active chapter, or `null` while loading/errored. */
  chapter: ReaderChapter | null;
  /** Host source used to resolve page URLs and fetch bytes. */
  source: Pick<ReaderSource, "resolvePageUrl" | "fetchPage">;
  /** Localized failure/stall messages. */
  messages: Pick<ReaderMessages, "pageFailed" | "pageStalled" | "retryConnection">;
  /** Watchdog stall timeout in milliseconds; defaults to 10000. */
  watchdogMs?: number | undefined;
  /** Optional host error callback for page failures. */
  onError?: ((error: ReaderError) => void) | undefined;
}

interface AssetScope {
  chapterId: string | null;
  watchdogMs: number;
}

interface ChapterAssetState extends AssetScope {
  states: Map<number, PageLoadState>;
  attempts: Map<number, number>;
  sizes: Map<number, PageSize>;
}

function inScope(state: ChapterAssetState, scope: AssetScope): boolean {
  return state.chapterId === scope.chapterId && state.watchdogMs === scope.watchdogMs;
}

/** Wrap a state update so stale chapter/watchdog scopes are ignored in one place. */
function scopedUpdate(
  scope: AssetScope,
  update: (previous: ChapterAssetState) => ChapterAssetState,
): (previous: ChapterAssetState) => ChapterAssetState {
  return (previous) => (inScope(previous, scope) ? update(previous) : previous);
}

function initialChapterState(scope: AssetScope, tracker: PageLoadTracker): ChapterAssetState {
  return {
    ...scope,
    states: tracker.snapshot(),
    attempts: new Map(),
    sizes: new Map(),
  };
}

/**
 * Own the reader's page-loading lifecycle behind one chapter-scoped controller
 * so layout views never duplicate blob caches, retry plumbing, or measured sizes.
 */
export function usePageAssets({
  chapter,
  source,
  messages,
  watchdogMs = DEFAULT_WATCHDOG_MS,
  onError,
}: UsePageAssetsOptions): PageAssetController {
  const { getOrLoad, peek } = useBlobCache();
  const chapterKey = chapter?.id ?? null;
  const [stored, setStored] = useState<ChapterAssetState>(() => ({
    chapterId: chapterKey,
    watchdogMs,
    states: new Map(),
    attempts: new Map(),
    sizes: new Map(),
  }));
  const scope = useMemo<AssetScope>(
    () => ({ chapterId: chapterKey, watchdogMs }),
    [chapterKey, watchdogMs],
  );

  const tracker = useMemo(() => {
    const next = new PageLoadTracker({
      watchdogMs: scope.watchdogMs,
      onChange: () =>
        setStored(scopedUpdate(scope, (previous) => ({ ...previous, states: next.snapshot() }))),
    });
    return next;
  }, [scope]);

  // Chapter switches and watchdog changes reset all tracked page bookkeeping
  // atomically during render, so no child commit sees the previous chapter's
  // attempts or sizes against the new chapter's pages.
  let active = stored;
  if (!inScope(active, scope)) {
    active = initialChapterState(scope, tracker);
    setStored(active);
  }

  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const attemptsRef = useRef(active.attempts);
  attemptsRef.current = active.attempts;
  const prefetchedRef = useRef<{ scope: AssetScope; keys: Set<string> }>({
    scope,
    keys: new Set(),
  });

  const hidden = useDocumentVisibility();
  useEffect(() => {
    if (hidden) tracker.pause(Date.now());
    else tracker.resume(Date.now());
  }, [hidden, tracker]);

  useEffect(() => {
    const timer = setInterval(() => tracker.tick(Date.now()), WATCHDOG_TICK_MS);
    return () => clearInterval(timer);
  }, [tracker]);

  const online = useOnlineStatus();
  const wasOnlineRef = useRef(online);
  useEffect(() => {
    if (online && !wasOnlineRef.current) {
      const retried = new Map<number, number>();
      for (const [pageIndex, state] of tracker.snapshot()) {
        if (state === "stalled" || state === "error") {
          retried.set(pageIndex, tracker.retry(pageIndex, Date.now()));
        }
      }
      if (retried.size > 0) {
        setStored(
          scopedUpdate(scope, (previous) => {
            const nextAttempts = new Map(previous.attempts);
            for (const [pageIndex, attempt] of retried) nextAttempts.set(pageIndex, attempt);
            return { ...previous, attempts: nextAttempts };
          }),
        );
      }
    }
    wasOnlineRef.current = online;
  }, [online, scope, tracker]);

  const urlFor = useCallback(
    (page: ReaderPage): string => {
      const activeChapter = chapterRef.current;
      const base =
        page.url ??
        (activeChapter === null ? "" : sourceRef.current.resolvePageUrl(page, activeChapter));
      return cacheBustUrl(base, active.attempts.get(page.index) ?? 0);
    },
    [active.attempts],
  );

  const load = useCallback(
    (url: string, signal: AbortSignal): Promise<string> =>
      getOrLoad(url, (target) => {
        const current = sourceRef.current;
        if (current.fetchPage !== undefined) return current.fetchPage(target, { signal });
        return fetchPageBlob(target, { signal });
      }),
    [getOrLoad],
  );

  const prefetch = useCallback(
    (targetChapterId: string, pages: readonly ReaderPage[]): void => {
      const activeChapter = chapterRef.current;
      if (activeChapter === null || activeChapter.id !== targetChapterId) return;
      if (prefetchedRef.current.scope !== scope) {
        prefetchedRef.current = { scope, keys: new Set() };
      }
      const seen = prefetchedRef.current.keys;
      const signal = new AbortController().signal;
      for (const page of pages) {
        const attempt = attemptsRef.current.get(page.index) ?? 0;
        const key = `${page.index}:${attempt}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const base = page.url ?? sourceRef.current.resolvePageUrl(page, activeChapter);
        const url = cacheBustUrl(base, attempt);
        if (peek(url) !== undefined) continue;
        void load(url, signal).catch(() => undefined);
      }
    },
    [load, peek, scope],
  );

  const markStart = useCallback(
    (pageIndex: number) => {
      const state = tracker.state(pageIndex);
      if (state === "idle" || state === "stalled") {
        tracker.start(pageIndex, Date.now());
      }
    },
    [tracker],
  );

  const markLoaded = useCallback(
    (loadedChapterId: string, pageIndex: number, size: PageSize) => {
      if (chapterRef.current?.id !== loadedChapterId) return;
      tracker.loaded(pageIndex, Date.now());
      if (!(size.width > 0) || !(size.height > 0)) return;
      setStored(
        scopedUpdate(scope, (previous) => {
          const existing = previous.sizes.get(pageIndex);
          if (existing?.width === size.width && existing.height === size.height) return previous;
          const nextSizes = new Map(previous.sizes);
          nextSizes.set(pageIndex, size);
          return { ...previous, sizes: nextSizes };
        }),
      );
    },
    [scope, tracker],
  );

  const markFailed = useCallback(
    (failedChapterId: string, pageIndex: number) => {
      if (chapterRef.current?.id !== failedChapterId) return;
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      const page = pageIndex + 1;
      // D7: offline failures are not permanent page errors. Stall them so the
      // online listener can re-arm every affected page on reconnect.
      if (offline) tracker.stall(pageIndex, Date.now());
      else tracker.failed(pageIndex, Date.now());
      onErrorRef.current?.({
        kind: "page",
        message: offline
          ? `${messages.retryConnection}: ${formatMessage(messages.pageStalled, { page })}`
          : formatMessage(messages.pageFailed, { page }),
        page: pageIndex,
      });
    },
    [messages.pageFailed, messages.pageStalled, messages.retryConnection, tracker],
  );

  const retry = useCallback(
    (pageIndex: number) => {
      const attempt = tracker.retry(pageIndex, Date.now());
      setStored(
        scopedUpdate(scope, (previous) => {
          const nextAttempts = new Map(previous.attempts);
          nextAttempts.set(pageIndex, attempt);
          return { ...previous, attempts: nextAttempts };
        }),
      );
    },
    [scope, tracker],
  );

  return useMemo<PageAssetController>(
    () => ({
      states: active.states,
      attempts: active.attempts,
      sizes: active.sizes,
      urlFor,
      peek,
      load,
      prefetch,
      markStart,
      markLoaded,
      markFailed,
      retry,
    }),
    [
      active.attempts,
      active.sizes,
      active.states,
      load,
      markFailed,
      markLoaded,
      markStart,
      peek,
      prefetch,
      retry,
      urlFor,
    ],
  );
}
