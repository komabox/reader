// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import type { ReaderSettings } from "../settings/types";
import { advanceContinuous, autoIntervalMs, autoStepSize } from "./stripScroll";

export interface UseStripAutoScrollOptions {
  /** The `.kx-strip` scroll container owned by StripView. */
  scrollRef: RefObject<HTMLElement | null>;
  settings: ReaderSettings;
  /** Whether auto-advance is currently playing. */
  playing: boolean;
  /** Called when the strip reaches its bottom or cannot scroll. */
  onStop?: (() => void) | undefined;
}

/**
 * Drives continuous (`requestAnimationFrame`) and stepped (`setTimeout`)
 * auto-scrolling inside the lazy strip layout. Hidden documents never
 * accumulate time, so returning to the tab never causes a jump.
 *
 * The continuous loop reads speed per frame so unrelated setting edits never
 * drop its clock; the stepped loop reschedules immediately only when its own
 * interval changes while reading step size per tick.
 */
export function useStripAutoScroll({
  scrollRef,
  settings,
  playing,
  onStop,
}: UseStripAutoScrollOptions): void {
  const onStopRef = useRef(onStop);
  onStopRef.current = onStop;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const autoRef = useRef(settings.autoScroll);
  autoRef.current = settings.autoScroll;

  const autoStyle = settings.autoScroll.style;
  // Only stepped mode schedules on interval; keeping this 0 in continuous mode
  // ensures interval edits never restart an active rAF loop.
  const stepIntervalMs = autoStyle === "step" ? autoIntervalMs(settings) : 0;

  useEffect(() => {
    if (!playing) return undefined;
    if (autoStyle === "continuous" && typeof requestAnimationFrame !== "function") {
      return undefined;
    }
    const container = scrollRef.current;
    if (container === null) return undefined;

    let cancelled = false;
    const finish = () => {
      if (cancelled) return;
      cancelled = true;
      onStopRef.current?.();
    };

    if (autoStyle === "continuous") {
      let frame = 0;
      let last: number | null = null;
      const schedule = () => {
        frame = requestAnimationFrame(tick);
      };
      const tick = (timestamp: number) => {
        if (cancelled || !playingRef.current) return;
        const max = Math.max(0, container.scrollHeight - container.clientHeight);
        if (max === 0) {
          finish();
          return;
        }
        if (last === null || document.hidden) {
          // Seed the clock on the first frame and after hidden periods so
          // elapsed background time is never applied as one large jump.
          last = timestamp;
          schedule();
          return;
        }
        const delta = timestamp - last;
        last = timestamp;
        const next = advanceContinuous(container.scrollTop, delta, autoRef.current.speed, max);
        container.scrollTop = next;
        if (next >= max) {
          finish();
          return;
        }
        schedule();
      };
      const onVisibilityChange = () => {
        if (!document.hidden) last = null;
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      schedule();
      return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
        document.removeEventListener("visibilitychange", onVisibilityChange);
      };
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleNextStep = () => {
      timer = setTimeout(step, stepIntervalMs);
    };
    const step = () => {
      if (cancelled || !playingRef.current) return;
      if (document.hidden) {
        scheduleNextStep();
        return;
      }
      const max = Math.max(0, container.scrollHeight - container.clientHeight);
      if (max === 0 || container.scrollTop >= max) {
        finish();
        return;
      }
      const { stepUnit, scrollStepPercent } = autoRef.current;
      const amount = autoStepSize(stepUnit, scrollStepPercent, container.clientHeight);
      const next = Math.min(container.scrollTop + amount, max);
      container.scrollTop = next;
      if (next >= max) {
        finish();
        return;
      }
      scheduleNextStep();
    };
    scheduleNextStep();

    return () => {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [autoStyle, playing, scrollRef, stepIntervalMs]);
}
