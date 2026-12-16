// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { MouseEvent, PointerEvent } from "react";
import { useRef } from "react";
import { DOUBLE_TAP_WINDOW_MS, isTapGesture, tapZone } from "./gestures";

/** Primary pointer-down snapshot owned by {@link usePointerTap} until release. */
export interface PointerStart {
  pointerId: number;
  x: number;
  y: number;
  startedAt: number;
}

/** Completed primary-pointer gesture shared by tap and drag resolvers. */
export interface PointerRelease {
  dx: number;
  dy: number;
  durationMs: number;
  wasTap: boolean;
}

/** Options for {@link usePointerTap}. */
export interface UsePointerTapOptions {
  /** Called for edge taps with the native click detail, and middle double taps with detail 2. */
  onTapZone: (zone: "left" | "middle" | "right", detail: number) => void;
}

/** DOM handlers for tap-only consumers that do not need drag session details. */
export interface PointerTapHandlers {
  onPointerDown: (event: PointerEvent<Element>) => void;
  onPointerUp: (event: PointerEvent<Element>) => void;
  onPointerCancel: () => void;
  onClick: (event: MouseEvent<Element>) => void;
}

/** Shared pointer tap/double-tap classifier consumed by paged and strip gestures. */
export interface PointerTapController {
  /** Begin tracking a primary-pointer gesture; returns `null` for non-primary buttons. */
  startPointer: (event: PointerEvent<Element>) => PointerStart | null;
  /** Snapshot of the active primary pointer, or `null` between gestures. */
  activePointer: () => PointerStart | null;
  /** Complete the active gesture if `pointerId` matches and record whether it was a tap. */
  endPointer: (event: PointerEvent<Element>) => PointerRelease | null;
  /** Clear the active pointer, recorded outcomes, and any pending middle-tap sequence. */
  cancelPointer: () => void;
  /** Mark the current gesture as handled by a swipe or drag so its click is suppressed. */
  markHandled: () => void;
  /** Resolve click events into edge taps or middle double taps. */
  onClick: (event: MouseEvent<Element>) => void;
  /** Ready-to-spread DOM handlers for tap-only consumers such as the strip view. */
  pointerHandlers: PointerTapHandlers;
}

/**
 * One source of truth for pointer tap classification, click suppression, and
 * the middle-third double-tap window across every reader layout.
 */
export function usePointerTap({ onTapZone }: UsePointerTapOptions): PointerTapController {
  const startRef = useRef<PointerStart | null>(null);
  const outcomeRef = useRef<{ wasTap: boolean } | null>(null);
  const handledRef = useRef(false);
  const lastMiddleTapRef = useRef<number | null>(null);

  const startPointer = (event: PointerEvent<Element>): PointerStart | null => {
    if (event.button !== 0) return null;
    outcomeRef.current = null;
    handledRef.current = false;
    const start: PointerStart = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startedAt: performance.now(),
    };
    startRef.current = start;
    return start;
  };

  const activePointer = (): PointerStart | null => startRef.current;

  const endPointer = (event: PointerEvent<Element>): PointerRelease | null => {
    const start = startRef.current;
    if (start === null || start.pointerId !== event.pointerId) return null;
    startRef.current = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const durationMs = performance.now() - start.startedAt;
    const wasTap = isTapGesture({ dx, dy, durationMs });
    outcomeRef.current = { wasTap };
    if (!wasTap) lastMiddleTapRef.current = null;
    return { dx, dy, durationMs, wasTap };
  };

  const cancelPointer = () => {
    startRef.current = null;
    outcomeRef.current = null;
    handledRef.current = false;
    lastMiddleTapRef.current = null;
  };

  const markHandled = () => {
    handledRef.current = true;
    outcomeRef.current = { wasTap: false };
    lastMiddleTapRef.current = null;
  };

  const onClick = (event: MouseEvent<Element>) => {
    const outcome = outcomeRef.current;
    const handled = handledRef.current;
    outcomeRef.current = null;
    handledRef.current = false;
    if (handled) return;
    if (outcome !== null && !outcome.wasTap) return;

    const target = event.target;
    if (target instanceof Element && target.closest("button") !== null) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const zone = tapZone(event.clientX - rect.left, rect.width);
    if (zone === "middle") {
      const now = performance.now();
      const last = lastMiddleTapRef.current;
      if (last !== null && now - last <= DOUBLE_TAP_WINDOW_MS) {
        lastMiddleTapRef.current = null;
        onTapZone("middle", 2);
        return;
      }
      lastMiddleTapRef.current = now;
      return;
    }
    lastMiddleTapRef.current = null;
    onTapZone(zone, event.detail);
  };

  const pointerHandlers: PointerTapHandlers = {
    onPointerDown: (event) => {
      startPointer(event);
    },
    onPointerUp: (event) => {
      endPointer(event);
    },
    onPointerCancel: cancelPointer,
    onClick,
  };

  return {
    startPointer,
    activePointer,
    endPointer,
    cancelPointer,
    markHandled,
    onClick,
    pointerHandlers,
  };
}
