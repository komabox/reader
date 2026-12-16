// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReaderSettings } from "../settings/types";

/**
 * Options for {@link useAutoAdvance}.
 *
 * @example
 * ```ts
 * const auto = useAutoAdvance({
 *   settings,
 *   enabled: chapterReady && hasPages,
 *   onPageTurn: () => turn("next"),
 * });
 * ```
 */
export interface UseAutoAdvanceOptions {
  settings: ReaderSettings;
  /** Whether a chapter with pages is ready; defaults to `true`. */
  enabled?: boolean | undefined;
  /** Advance to the next page; return `false` to stop auto-advance. */
  // An omitted return value means "continue".
  onPageTurn: () => boolean | void;
}

/** State and controls returned by {@link useAutoAdvance}. */
export interface UseAutoAdvanceResult {
  /** Whether auto-advance is currently running. */
  playing: boolean;
  /**
   * Starts or stops auto-advance. While `enabled` is false the hook stops
   * itself again, so toggling a disabled reader has no lasting effect.
   */
  toggle: () => void;
  /** Stops auto-advance. */
  stop: () => void;
}

/**
 * Owns auto-advance play state for the reader and drives automatic page turns
 * in paged layouts. Strip-mode scrolling is driven inside the lazy StripView
 * using the `playing` flag and `stop` callback returned here.
 *
 * Hidden documents do not advance, so returning to the tab never causes a burst
 * of page turns.
 *
 * @example
 * ```tsx
 * const { playing, toggle, stop } = useAutoAdvance({
 *   settings,
 *   enabled,
 *   onPageTurn: () => {
 *     if (atLastSpread) return false;
 *     turn("next");
 *     return true;
 *   },
 * });
 * ```
 */
export function useAutoAdvance({
  settings,
  enabled = true,
  onPageTurn,
}: UseAutoAdvanceOptions): UseAutoAdvanceResult {
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const onPageTurnRef = useRef(onPageTurn);
  onPageTurnRef.current = onPageTurn;

  const applyPlaying = useCallback((next: boolean) => {
    playingRef.current = next;
    setPlaying(next);
  }, []);
  const stop = useCallback(() => applyPlaying(false), [applyPlaying]);
  const toggle = useCallback(() => applyPlaying(!playingRef.current), [applyPlaying]);

  // A chapter swap or empty chapter disarms auto-advance instead of leaving it
  // armed to resume on content the reader never chose.
  useEffect(() => {
    if (!enabled && playing) stop();
  }, [enabled, playing, stop]);

  const mode = settings.mode;
  const pageIntervalMs = settings.autoScroll.pageTurnInterval * 1000;

  // Paged: turn a page on each interval until the callback reports the end.
  useEffect(() => {
    if (!playing || !enabled) return undefined;
    if (mode === "strip") return undefined;

    let cancelled = false;
    const timer = setInterval(() => {
      if (cancelled || !playingRef.current) return;
      if (document.hidden) return;
      if (onPageTurnRef.current() === false) {
        cancelled = true;
        stop();
      }
    }, pageIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, mode, pageIntervalMs, playing, stop]);

  return { playing, toggle, stop };
}
