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
  /** Drop a pending single tap (for example on pointer cancel or unmount). */
  cancel: () => void;
}

/**
 * Distinguish single from double taps with a click-count timer. The single
 * callback waits `delayMs` so a second click can cancel it; the double callback
 * runs immediately and never lets a duplicate single action through.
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
  const singleRef = useRef(onSingleTap);
  singleRef.current = onSingleTap;
  const doubleRef = useRef(onDoubleTap);
  doubleRef.current = onDoubleTap;
  const delayRef = useRef(delayMs);
  delayRef.current = delayMs;

  const cancel = useCallback(() => {
    if (timerRef.current === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  const onClick = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      doubleRef.current?.();
      return;
    }
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      singleRef.current?.();
    }, delayRef.current);
  }, []);

  return { onClick, cancel };
}
