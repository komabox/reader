// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "react";
import type { ReaderChapter, ReaderSource } from "../types";

/** Options for {@link usePlaceholderPoll}. */
export interface UsePlaceholderPollOptions {
  /** Currently loaded chapter; polling only runs while `ready === false`. */
  chapter: ReaderChapter | null;
  /** Chapter id forwarded to `refreshChapter` as `{ chapterId }`. */
  chapterId?: string | undefined;
  /** Source refresher; polling is disabled when this is omitted. */
  refreshChapter?: ReaderSource["refreshChapter"] | undefined;
  /** Milliseconds between polls; defaults to 2500. */
  intervalMs?: number | undefined;
  /** Called with every refreshed chapter, including the one that flips ready. */
  onUpdate: (chapter: ReaderChapter) => void;
}

/**
 * Poll a source's `refreshChapter` while a placeholder chapter is not ready.
 *
 * Polling starts after the first interval (never immediately), keeps only one
 * request in flight, and stops as soon as the supplied chapter is no longer a
 * placeholder. Unmounting or changing chapters aborts the in-flight request.
 *
 * @example
 * ```tsx
 * usePlaceholderPoll({
 *   chapter,
 *   chapterId,
 *   refreshChapter: source.refreshChapter,
 *   intervalMs: 2500,
 *   onUpdate: replaceChapter,
 * });
 * ```
 */
export function usePlaceholderPoll({
  chapter,
  chapterId,
  refreshChapter,
  intervalMs = 2500,
  onUpdate,
}: UsePlaceholderPollOptions): void {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const refreshRef = useRef(refreshChapter);
  refreshRef.current = refreshChapter;

  const waiting = chapter !== null && chapter.ready === false;
  const canRefresh = refreshChapter !== undefined;

  useEffect(() => {
    if (!waiting || !canRefresh) return undefined;

    const controller = new AbortController();
    const request: { chapterId?: string; signal: AbortSignal } = {
      signal: controller.signal,
    };
    if (chapterId !== undefined) request.chapterId = chapterId;

    let inFlight = false;
    const timer = setInterval(
      () => {
        if (inFlight) return;
        // Read the latest refresher each tick so an inline wrapper identity
        // change neither restarts the interval nor pins a stale closure.
        const refresh = refreshRef.current;
        if (refresh === undefined) return;
        inFlight = true;
        void refresh(request)
          .then((next) => {
            if (!controller.signal.aborted) onUpdateRef.current(next);
          })
          .catch(() => undefined)
          .finally(() => {
            inFlight = false;
          });
      },
      Math.max(1, intervalMs),
    );

    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [waiting, chapterId, intervalMs, canRefresh]);
}
