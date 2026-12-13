// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildSpreads,
  isLandscapePage,
  readingPageForSpread,
  type Spread,
  spreadIndexForPage,
} from "../layout/spreads";
import { type PageLoadState, PageLoadTracker } from "../pages/pageState";
import { defaultSettingsFor, SETTINGS_KEY } from "../settings/defaults";
import { detectDeviceClass } from "../settings/device";
import { normalizeSettings } from "../settings/normalize";
import { loadSettingsWithDefaults, saveSettings } from "../settings/storage";
import type { DeviceClass, ReaderMessages, ReaderSettings } from "../settings/types";
import { SETTINGS_VERSION } from "../settings/types";
import type { ReaderChapter, ReaderError, ReaderPage, ReaderProps, ReaderStorage } from "../types";
import { formatMessage } from "../util/i18n";
import { useDocumentVisibility, useOnlineStatus } from "../util/visibility";

const EMPTY_PAGES: ReaderPage[] = [];
const DEFAULT_WATCHDOG_MS = 10_000;
const WATCHDOG_TICK_MS = 1000;

/**
 * Overlay currently shown above the reader, or `null` when none is open.
 *
 * @example
 * ```ts
 * const panel: ReaderPanel = "rail";
 * ```
 */
export type ReaderPanel = "rail" | "settings" | "chapters" | "comments" | "shortcuts";

function resolveLocalStorage(): ReaderStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return String(error);
}

function readingPageAt(spreads: Spread[], pageIndex: number): number {
  if (spreads.length === 0) return pageIndex;
  const found = spreadIndexForPage(spreads, pageIndex);
  const index = Math.max(0, Math.min(Math.max(found, 0), spreads.length - 1));
  const spread = spreads[index];
  return spread === undefined ? pageIndex : readingPageForSpread(spread);
}

/**
 * Internal state and behaviour for the {@link Reader} shell.
 *
 * Owns chapter loading (with per-load abort), settings precedence and
 * persistence, spread derivation, page load tracking, chrome visibility and
 * page turns. Later tasks add panels, auto-advance and strip mode on top.
 *
 * @example
 * ```tsx
 * const state = useReaderState(props, messages);
 * ```
 */
export function useReaderState(props: ReaderProps, messages: ReaderMessages) {
  const [chapter, setChapter] = useState<ReaderChapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [chapterError, setChapterError] = useState<ReaderError | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [uncontrolledChapterId] = useState<string | undefined>(props.initialChapterId);
  const chapterId = props.chapterId !== undefined ? props.chapterId : uncontrolledChapterId;

  const [page, setPage] = useState(() => Math.max(0, props.initialPage ?? 0));
  useEffect(() => {
    if (props.page !== undefined) setPage(Math.max(0, props.page));
  }, [props.page]);

  const [device, setDevice] = useState<DeviceClass>("desktop");
  const [storedSettings, setStoredSettings] = useState<ReaderSettings>(() =>
    defaultSettingsFor("desktop"),
  );
  const storageKey = props.storageKey ?? SETTINGS_KEY;
  const defaultsKey = JSON.stringify(props.defaultSettings ?? null);

  const sourceRef = useRef(props.source);
  sourceRef.current = props.source;
  const propsStorageRef = useRef(props.storage);
  propsStorageRef.current = props.storage;
  const defaultsRef = useRef(props.defaultSettings);
  defaultsRef.current = props.defaultSettings;
  const storageKeyRef = useRef(storageKey);
  storageKeyRef.current = storageKey;
  const activeStorageRef = useRef<ReaderStorage | null>(null);
  const deviceRef = useRef(device);
  deviceRef.current = device;
  const storedSettingsRef = useRef(storedSettings);
  storedSettingsRef.current = storedSettings;
  const pagePropRef = useRef(props.page);
  pagePropRef.current = props.page;
  const onErrorRef = useRef(props.onError);
  onErrorRef.current = props.onError;
  const onPageChangeRef = useRef(props.onPageChange);
  onPageChangeRef.current = props.onPageChange;
  const chapterRef = useRef(chapter);
  chapterRef.current = chapter;
  const loadedChapterIdRef = useRef<string | null>(null);
  const lastEmittedRef = useRef<{ chapterId: string; page: number } | null>(null);

  // D11: host defaults layer over device defaults before storage is read.
  // Runs in an effect so localStorage is only touched on the client.
  // biome-ignore lint/correctness/useExhaustiveDependencies: storageKey/defaultsKey intentionally reload persisted settings through refs.
  useEffect(() => {
    const nextDevice = detectDeviceClass();
    const storage =
      propsStorageRef.current === undefined ? resolveLocalStorage() : propsStorageRef.current;
    activeStorageRef.current = storage;
    deviceRef.current = nextDevice;
    setDevice(nextDevice);
    setStoredSettings(
      loadSettingsWithDefaults(storage, storageKeyRef.current, nextDevice, defaultsRef.current),
    );
  }, [defaultsKey, storageKey]);

  const settings = useMemo(() => {
    if (props.settings === undefined) return storedSettings;
    // Controlled settings override both host defaults and stored values.
    return normalizeSettings({ ...storedSettings, ...props.settings }, device);
  }, [props.settings, storedSettings, device]);

  const updateSettings = useCallback(
    (patch: Partial<ReaderSettings>) => {
      const next = normalizeSettings(
        { ...storedSettingsRef.current, ...patch, version: SETTINGS_VERSION },
        deviceRef.current,
      );
      storedSettingsRef.current = next;
      setStoredSettings(next);
      if (props.settings === undefined) {
        saveSettings(activeStorageRef.current, storageKeyRef.current, next);
      }
      props.onSettingsChange?.(next);
    },
    [props.onSettingsChange, props.settings],
  );

  const pages = chapter?.pages ?? EMPTY_PAGES;
  const pageCount = pages.length;

  const landscapePages = useMemo(() => {
    const result = new Set<number>();
    for (const pageItem of pages) {
      if (isLandscapePage(pageItem)) result.add(pageItem.index);
    }
    return result;
  }, [pages]);

  const spreads = useMemo(
    () =>
      buildSpreads({
        pageCount,
        // Strip mode keeps a single-page spread order until Task 15 renders it.
        mode: settings.mode === "strip" ? "single" : settings.mode,
        direction: settings.direction,
        offsetDoublePage: settings.offsetDoublePage,
        landscapePages,
      }),
    [pageCount, settings.mode, settings.direction, settings.offsetDoublePage, landscapePages],
  );

  // Controlled page changes apply immediately; the effect above keeps internal
  // state in sync for when the prop becomes uncontrolled.
  const activePage = props.page !== undefined ? props.page : page;
  const clampedPage = pageCount === 0 ? 0 : Math.min(Math.max(activePage, 0), pageCount - 1);
  const foundSpread = spreadIndexForPage(spreads, clampedPage);
  const spreadIndex =
    spreads.length === 0 ? 0 : Math.max(0, Math.min(Math.max(foundSpread, 0), spreads.length - 1));
  const currentSpread = spreads[spreadIndex];
  const currentReadingPage =
    currentSpread === undefined ? clampedPage : readingPageForSpread(currentSpread);
  const internalPage = pageCount === 0 ? 0 : Math.min(Math.max(page, 0), pageCount - 1);
  const internalReadingPage = readingPageAt(spreads, internalPage);

  const [pageStates, setPageStates] = useState<Map<number, PageLoadState>>(() => new Map());
  const [attempts, setAttempts] = useState<Map<number, number>>(() => new Map());
  const [chromeVisible, setChromeVisible] = useState(true);
  const [panel, setPanel] = useState<ReaderPanel | null>(null);
  const [endCardOpen, setEndCardOpen] = useState(false);
  const panelRef = useRef<ReaderPanel | null>(panel);
  panelRef.current = panel;
  // Remember when a panel replaced the rail so closing it can return to the
  // still-mounted rail, keeping the triggering button available for focus.
  const panelOriginRef = useRef<ReaderPanel | null>(null);
  const watchdogMs = props.watchdogMs ?? DEFAULT_WATCHDOG_MS;
  const chapterKey = chapter?.id ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: chapterKey intentionally drops page states when the chapter changes.
  const tracker = useMemo(() => {
    const next = new PageLoadTracker({
      watchdogMs,
      onChange: () => setPageStates(next.snapshot()),
    });
    return next;
  }, [chapterKey, watchdogMs]);

  // A new chapter resets page load bookkeeping.
  useEffect(() => {
    setPageStates(tracker.snapshot());
    setAttempts(new Map());
  }, [tracker]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadToken intentionally re-runs the chapter request for retry.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setChapterError(null);
    // Drop the previous chapter so placeholder polling and page turns cannot run
    // against stale content while the next request is in flight.
    setChapter(null);

    const request: { chapterId?: string; signal: AbortSignal } = {
      signal: controller.signal,
    };
    if (chapterId !== undefined) request.chapterId = chapterId;

    sourceRef.current
      .loadChapter(request)
      .then((next) => {
        if (controller.signal.aborted) return;
        const previousId = loadedChapterIdRef.current;
        loadedChapterIdRef.current = next.id;
        if (previousId !== null && previousId !== next.id && pagePropRef.current === undefined) {
          setPage(0);
        }
        setChapter(next);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = errorMessage(error);
        setChapterError({ kind: "chapter", message, cause: error });
        setLoading(false);
        onErrorRef.current?.({ kind: "chapter", message, cause: error });
      });

    return () => controller.abort();
  }, [chapterId, reloadToken]);

  const retryChapter = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const replaceChapter = useCallback((next: ReaderChapter) => {
    const wasWaiting = chapterRef.current?.ready === false;
    chapterRef.current = next;
    loadedChapterIdRef.current = next.id;
    setChapter(next);
    if (wasWaiting && next.ready !== false && pagePropRef.current === undefined) {
      setPage(0);
    }
  }, []);

  const toggleChrome = useCallback(() => {
    setChromeVisible((visible) => !visible);
  }, []);

  const openPanel = useCallback((next: ReaderPanel) => {
    panelOriginRef.current = next === "rail" ? null : panelRef.current;
    setPanel(next);
    // Panels and the rail live inside the chrome overlay; opening one must not
    // leave it visibility-hidden when a tap previously hid the chrome.
    setChromeVisible(true);
  }, []);

  const closePanel = useCallback(() => {
    const origin = panelOriginRef.current;
    panelOriginRef.current = null;
    setPanel(origin === "rail" ? "rail" : null);
  }, []);

  const jumpToSpread = useCallback(
    (target: number) => {
      if (spreads.length === 0) return;
      const index = Math.max(0, Math.min(spreads.length - 1, target));
      const targetSpread = spreads[index];
      if (targetSpread === undefined) return;
      const nextPage = readingPageForSpread(targetSpread);
      if (nextPage === currentReadingPage) return;
      setPage(nextPage);
      // A controlled page prop will not react to setPage, so emit the intended
      // page now and seed the baseline. The centralized effect below skips the
      // stale render until the prop catches up, avoiding a duplicate.
      if (pagePropRef.current === undefined) return;
      const activeChapter = chapterRef.current;
      if (activeChapter === null) return;
      lastEmittedRef.current = { chapterId: activeChapter.id, page: nextPage };
      onPageChangeRef.current?.(nextPage, activeChapter);
    },
    [spreads, currentReadingPage],
  );

  const turn = useCallback(
    (direction: "prev" | "next") => {
      if (spreads.length === 0) return;
      // The end card is a virtual step after the final spread: forward from the
      // last spread opens it, and back returns to that spread.
      if (endCardOpen) {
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

  // Changing chapter or jumping to another spread dismisses the card.
  // biome-ignore lint/correctness/useExhaustiveDependencies: chapterKey and spreadIndex intentionally re-trigger the dismissal.
  useEffect(() => {
    setEndCardOpen(false);
  }, [chapterKey, spreadIndex]);

  // Emit for every actual reading-page change (turn, chapter/placeholder reset,
  // or controlled page update) while skipping the initial mount. Comparing
  // against the last reading page also suppresses chapter-transfer rerenders.
  useEffect(() => {
    if (chapter === null) return;
    const next = { chapterId: chapter.id, page: currentReadingPage };
    const previous = lastEmittedRef.current;
    if (previous === null) {
      lastEmittedRef.current = next;
      return;
    }
    if (previous.chapterId === next.chapterId && previous.page === next.page) return;
    if (
      pagePropRef.current !== undefined &&
      previous.chapterId === chapter.id &&
      previous.page === internalReadingPage
    ) {
      // Controlled gesture emission is ahead of the page prop; wait for it.
      return;
    }
    lastEmittedRef.current = next;
    onPageChangeRef.current?.(currentReadingPage, chapter);
  }, [chapter, currentReadingPage, internalReadingPage]);

  const handlePageLoad = useCallback(
    (pageIndex: number) => {
      tracker.loaded(pageIndex, Date.now());
    },
    [tracker],
  );

  const handlePageError = useCallback(
    (pageIndex: number) => {
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      const page = pageIndex + 1;
      // D7: offline failures are not permanent page errors. Stall them so the
      // existing online listener can re-arm every affected page on reconnect.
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
    [tracker, messages.pageFailed, messages.pageStalled, messages.retryConnection],
  );

  const handlePageRetry = useCallback(
    (pageIndex: number) => {
      const attempt = tracker.retry(pageIndex, Date.now());
      setAttempts((previous) => {
        const next = new Map(previous);
        next.set(pageIndex, attempt);
        return next;
      });
    },
    [tracker],
  );

  // PagedView calls this as each mounted page begins fetching. Starting only
  // idle/stalled pages lets a remounted stalled page recover without resetting
  // loaded/error/loading pages, and placeholder mode never reaches this call.
  const handlePageStart = useCallback(
    (pageIndex: number) => {
      const state = tracker.state(pageIndex);
      if (state === "idle" || state === "stalled") {
        tracker.start(pageIndex, Date.now());
      }
    },
    [tracker],
  );

  // Strip mode reports the topmost visible page as the reader scrolls. Update
  // the internal page so the centralized effect emits for uncontrolled readers;
  // when `page` is controlled, emit the target directly and seed the baseline so
  // the stale prop does not emit a second time before it catches up.
  const handleVisiblePage = useCallback(
    (pageIndex: number) => {
      if (pageCount === 0) return;
      const nextPage = Math.max(0, Math.min(pageIndex, pageCount - 1));
      setPage(nextPage);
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
      lastEmittedRef.current = { chapterId: activeChapter.id, page: nextReading };
      onPageChangeRef.current?.(nextReading, activeChapter);
    },
    [pageCount, spreads],
  );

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
        setAttempts((previous) => {
          const next = new Map(previous);
          for (const [pageIndex, attempt] of retried) next.set(pageIndex, attempt);
          return next;
        });
      }
    }
    wasOnlineRef.current = online;
  }, [online, tracker]);

  return {
    chapter,
    chapterId,
    chapterError,
    loading,
    device,
    settings,
    updateSettings,
    page: clampedPage,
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
    onPageLoad: handlePageLoad,
    onPageError: handlePageError,
    onPageRetry: handlePageRetry,
    onPageStart: handlePageStart,
    onVisiblePage: handleVisiblePage,
  };
}
