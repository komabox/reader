// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ReaderSettings } from "../settings/types";
import { advanceContinuous, autoIntervalMs, pageTurnIntervalMs } from "./autoAdvance";

/**
 * Options for {@link useAutoAdvance}.
 *
 * @example
 * ```ts
 * const auto = useAutoAdvance({
 *   settings,
 *   scrollRef,
 *   enabled: chapterReady && hasPages,
 *   onPageTurn: () => turn("next"),
 * });
 * ```
 */
export interface UseAutoAdvanceOptions {
  settings: ReaderSettings;
  /** The long-strip scroll container; ignored by paged layouts. */
  scrollRef: RefObject<HTMLElement | null>;
  /** Whether a chapter with pages is ready; defaults to `true`. */
  enabled?: boolean | undefined;
  /** Advance to the next page; return `false` to stop auto-advance. */
  // biome-ignore lint/suspicious/noConfusingVoidType: an omitted return value means "continue".
  onPageTurn: () => boolean | void;
  /**
   * Called once when a strip reaches its maximum scroll offset. Not called when
   * the strip has nothing to scroll (`scrollHeight === clientHeight`).
   */
  onReachEnd?: (() => void) | undefined;
  /**
   * Overrides the default strip step scroll; receives the step in pixels. The
   * end of the strip is decided from the intended offset, so the callback may
   * scroll asynchronously, such as with smooth scrolling.
   */
  onStep?: ((amount: number) => void) | undefined;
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
  /** Stops auto-advance without reporting the end of the strip. */
  stop: () => void;
}

/**
 * Drives auto-advance for the reader: continuous or stepped scrolling in strip
 * mode, and automatic page turns in paged modes.
 *
 * Timers, animation frames and listeners are owned by effects, so stopping,
 * unmounting or changing the relevant settings always tears them down. Hidden
 * documents do not accumulate time, so returning to the tab never causes a
 * burst of scrolling or page turns.
 *
 * @example
 * ```tsx
 * const { playing, toggle } = useAutoAdvance({
 *   settings,
 *   scrollRef,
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
  scrollRef,
  enabled = true,
  onPageTurn,
  onReachEnd,
  onStep,
}: UseAutoAdvanceOptions): UseAutoAdvanceResult {
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const callbacksRef = useRef({ onPageTurn, onReachEnd, onStep });
  callbacksRef.current = { onPageTurn, onReachEnd, onStep };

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
  const autoStyle = settings.autoScroll.style;
  const speed = settings.autoScroll.speed;
  const stepUnit = settings.autoScroll.stepUnit;
  const scrollStepPercent = settings.autoScroll.scrollStepPercent;
  const intervalMs = autoIntervalMs(settings);
  const pageIntervalMs = pageTurnIntervalMs(settings);

  // Continuous strip: one frame advances scrollTop by speed * dt / 1000.
  useEffect(() => {
    if (!playing || !enabled) return undefined;
    if (mode !== "strip" || autoStyle !== "continuous") return undefined;
    if (typeof requestAnimationFrame !== "function") return undefined;
    const container = scrollRef.current;
    if (container === null) return undefined;
    const strip = container;

    let frame = 0;
    let last: number | null = null;
    let cancelled = false;

    function finish(reportEnd: boolean) {
      if (cancelled) return;
      cancelled = true;
      stop();
      if (reportEnd) callbacksRef.current.onReachEnd?.();
    }

    function schedule() {
      frame = requestAnimationFrame(tick);
    }

    function tick(timestamp: number) {
      if (cancelled || !playingRef.current) return;
      const max = Math.max(0, strip.scrollHeight - strip.clientHeight);
      if (max === 0) {
        // Nothing can move, so there is no end to report: stop quietly instead
        // of firing onReachEnd on a frame that could never scroll.
        finish(false);
        return;
      }
      if (last === null || document.hidden) {
        // Seed the clock on the first frame and after hidden periods so the
        // elapsed background time is never applied as one large jump.
        last = timestamp;
        schedule();
        return;
      }
      const delta = timestamp - last;
      last = timestamp;
      const next = advanceContinuous(strip.scrollTop, delta, speed, max);
      strip.scrollTop = next;
      if (next >= max) {
        finish(true);
        return;
      }
      schedule();
    }

    function onVisibilityChange() {
      if (!document.hidden) last = null;
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    schedule();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [autoStyle, enabled, mode, playing, scrollRef, speed, stop]);

  // Stepped strip: discrete advances at the configured interval.
  useEffect(() => {
    if (!playing || !enabled) return undefined;
    if (mode !== "strip" || autoStyle !== "step") return undefined;
    const container = scrollRef.current;
    if (container === null) return undefined;

    let cancelled = false;

    function finish(reportEnd: boolean) {
      if (cancelled) return;
      cancelled = true;
      stop();
      if (reportEnd) callbacksRef.current.onReachEnd?.();
    }

    const timer = setInterval(() => {
      if (cancelled || !playingRef.current) return;
      if (document.hidden) return;
      const max = Math.max(0, container.scrollHeight - container.clientHeight);
      if (max === 0) {
        // Nothing can move, so there is no end to report: stop quietly instead
        // of firing onReachEnd on a tick that could never scroll.
        finish(false);
        return;
      }
      if (container.scrollTop >= max) {
        finish(true);
        return;
      }
      const amount =
        stepUnit === "page"
          ? container.clientHeight
          : (container.clientHeight * scrollStepPercent) / 100;
      // `onStep` may scroll asynchronously (smooth scrolling, a host animation),
      // so decide the end from the offset this step is heading for instead of
      // reading scrollTop after the callback, which may not have moved yet.
      const reachesEnd = container.scrollTop + amount >= max;
      const step = callbacksRef.current.onStep;
      if (step !== undefined) {
        step(amount);
      } else {
        container.scrollTop = Math.min(container.scrollTop + amount, max);
      }
      if (reachesEnd) finish(true);
    }, intervalMs);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [autoStyle, enabled, intervalMs, mode, playing, scrollRef, scrollStepPercent, stepUnit, stop]);

  // Paged: turn a page on each interval until the callback reports the end.
  useEffect(() => {
    if (!playing || !enabled) return undefined;
    if (mode === "strip") return undefined;

    let cancelled = false;
    const timer = setInterval(() => {
      if (cancelled || !playingRef.current) return;
      if (document.hidden) return;
      if (callbacksRef.current.onPageTurn() === false) {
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
