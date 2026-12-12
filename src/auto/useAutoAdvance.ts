// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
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
  /** Called once when a strip reaches its maximum scroll offset. */
  onReachEnd?: (() => void) | undefined;
  /** Overrides the default strip step scroll; receives the step in pixels. */
  onStep?: ((amount: number) => void) | undefined;
}

/** State and controls returned by {@link useAutoAdvance}. */
export interface UseAutoAdvanceResult {
  playing: boolean;
  toggle: () => void;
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

    function finish() {
      if (cancelled) return;
      cancelled = true;
      stop();
      callbacksRef.current.onReachEnd?.();
    }

    function schedule() {
      frame = requestAnimationFrame(tick);
    }

    function tick(timestamp: number) {
      if (cancelled || !playingRef.current) return;
      if (last === null || document.hidden) {
        // Seed the clock on the first frame and after hidden periods so the
        // elapsed background time is never applied as one large jump.
        last = timestamp;
        schedule();
        return;
      }
      const delta = timestamp - last;
      last = timestamp;
      const max = Math.max(0, strip.scrollHeight - strip.clientHeight);
      const next = advanceContinuous(strip.scrollTop, delta, speed, max);
      strip.scrollTop = next;
      if (next >= max) {
        finish();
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

    function finish() {
      if (cancelled) return;
      cancelled = true;
      stop();
      callbacksRef.current.onReachEnd?.();
    }

    const timer = setInterval(() => {
      if (cancelled || !playingRef.current) return;
      if (document.hidden) return;
      const max = Math.max(0, container.scrollHeight - container.clientHeight);
      if (container.scrollTop >= max) {
        finish();
        return;
      }
      const amount =
        stepUnit === "page"
          ? container.clientHeight
          : (container.clientHeight * scrollStepPercent) / 100;
      const step = callbacksRef.current.onStep;
      if (step !== undefined) {
        step(amount);
      } else {
        container.scrollTop = Math.min(container.scrollTop + amount, max);
      }
      if (container.scrollTop >= max) finish();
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
