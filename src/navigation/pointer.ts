// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef } from "react";

/**
 * Options for {@link usePointerTap}.
 *
 * @example
 * ```tsx
 * usePointerTap({ onSingleTap: toggleChrome, onDoubleTap: openRail });
 * ```
 */
export interface PointerTapOptions {
  /** Runs after `delayMs` when no second tap arrives. */
  onSingleTap?: (() => void) | undefined;
  /** Runs immediately when a second tap arrives inside `delayMs`. */
  onDoubleTap?: (() => void) | undefined;
  /** Double-tap window in milliseconds; defaults to 280. */
  delayMs?: number | undefined;
}

/**
 * Handlers returned by {@link usePointerTap}.
 *
 * @example
 * ```tsx
 * const tap = usePointerTap({ onSingleTap: toggleChrome });
 * <div onClick={tap.onClick} />
 * ```
 */
export interface PointerTapHandlers {
  /** Record a tap and schedule or resolve the single/double distinction. */
  onClick: () => void;
  /**
   * Drop a pending single tap and forget the previous tap. Used on pointer
   * cancel, drags and swipes so a stale single action cannot fire.
   */
  cancel: () => void;
  /**
   * Drop a pending single tap but keep the previous tap timestamp so a second
   * click in the window still resolves as a double tap. Used when a new
   * pointer goes down.
   */
  cancelPending: () => void;
}

/**
 * Distinguish single from double taps with a click-count timer. The single
 * callback waits `delayMs` so a second click can cancel it; the double callback
 * runs immediately and never lets a duplicate single action through.
 *
 * A pending single is also cancelable from a pointer handler. Cancelling the
 * timer keeps the last tap timestamp, so pointerdown followed by a second click
 * still resolves as a double tap while a drag or swipe can cancel both.
 *
 * @example
 * ```tsx
 * const { onClick } = usePointerTap({
 *   onSingleTap: () => toggleChrome(),
 *   onDoubleTap: () => openPanel("rail"),
 * });
 * ```
 */
export function usePointerTap({
  onSingleTap,
  onDoubleTap,
  delayMs = 280,
}: PointerTapOptions): PointerTapHandlers {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<number | null>(null);
  const singleRef = useRef(onSingleTap);
  singleRef.current = onSingleTap;
  const doubleRef = useRef(onDoubleTap);
  doubleRef.current = onDoubleTap;
  const delayRef = useRef(delayMs);
  delayRef.current = delayMs;

  const clearTimer = useCallback(() => {
    if (timerRef.current === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const cancel = useCallback(() => {
    clearTimer();
    lastTapRef.current = null;
  }, [clearTimer]);

  const cancelPending = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  useEffect(() => cancel, [cancel]);

  const onClick = useCallback(() => {
    const now = Date.now();
    const last = lastTapRef.current;
    const withinWindow = last !== null && now - last <= delayRef.current;
    if (timerRef.current !== null || withinWindow) {
      clearTimer();
      lastTapRef.current = null;
      doubleRef.current?.();
      return;
    }

    lastTapRef.current = now;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      lastTapRef.current = null;
      singleRef.current?.();
    }, delayRef.current);
  }, [clearTimer]);

  return { onClick, cancel, cancelPending };
}
