// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type * as React from "react";
import { useCallback, useRef } from "react";
import type { PageDirection } from "../settings/types";
import { usePointerTap } from "./pointer";
import { resolveSwipe, tapZone } from "./swipe";

/** Maximum pointer travel for a gesture to still count as a tap. */
const TAP_MAX_DISTANCE = 8;

/** Maximum gesture length for a tap; longer presses do not toggle. */
const TAP_MAX_DURATION_MS = 250;

/** Movement is measured on pointer release, so this handler is intentionally inert. */
const noopPointerMove = () => {};

interface PointerSession {
  pointerId: number;
  x: number;
  y: number;
  startedAt: number;
}

interface GestureOutcome {
  wasTap: boolean;
}

/**
 * Options for {@link useSwipe}.
 *
 * @example
 * ```tsx
 * const handlers = useSwipe({
 *   enabled: settings.swipeToTurnPages,
 *   direction: settings.direction,
 *   onSwipe: turn,
 *   onTapZone: handleTapZone,
 * });
 * ```
 */
export interface UseSwipeOptions {
  /** Swipes only; taps keep working when this is false. */
  enabled: boolean;
  /** Page progression direction used to invert the gesture. */
  direction: PageDirection;
  /** Called when a completed gesture resolves to a page turn. */
  onSwipe: (direction: "prev" | "next") => void;
  /**
   * Called for a tap in a third of the stage. Edge taps report immediately with
   * the click detail; middle taps are resolved by the double-tap timer, so they
   * report `detail` 1 (single) or 2 (double).
   */
  onTapZone: (zone: "left" | "middle" | "right", detail: number) => void;
}

/**
 * Pointer handlers for a paged stage. Tracks pointer down/up, resolves swipes
 * through {@link resolveSwipe}, maps taps through {@link tapZone}, suppresses
 * the browser's synthesized click after a swipe, and defers middle-zone taps so
 * a double tap can toggle the chrome without also firing the single action.
 *
 * @example
 * ```tsx
 * <div {...useSwipe({ enabled, direction, onSwipe, onTapZone })} />
 * ```
 */
export interface SwipeHandlers {
  onPointerDown: (event: React.PointerEvent<Element>) => void;
  onPointerMove: (event: React.PointerEvent<Element>) => void;
  onPointerUp: (event: React.PointerEvent<Element>) => void;
  onPointerCancel: (event: React.PointerEvent<Element>) => void;
  onClick: (event: React.MouseEvent<Element>) => void;
}

/**
 * Wire swipe and tap gestures to plain pointer handlers.
 *
 * @example
 * ```tsx
 * const pointerHandlers = useSwipe({
 *   enabled: true,
 *   direction: "ltr",
 *   onSwipe: (direction) => turn(direction),
 *   onTapZone: (zone) => handleTap(zone),
 * });
 * ```
 */
export function useSwipe({
  enabled,
  direction,
  onSwipe,
  onTapZone,
}: UseSwipeOptions): SwipeHandlers {
  const sessionRef = useRef<PointerSession | null>(null);
  const outcomeRef = useRef<GestureOutcome | null>(null);
  const swipeHandledRef = useRef(false);

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const directionRef = useRef(direction);
  directionRef.current = direction;
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  const onTapZoneRef = useRef(onTapZone);
  onTapZoneRef.current = onTapZone;

  const handleSingleTap = useCallback(() => {
    onTapZoneRef.current("middle", 1);
  }, []);
  const handleDoubleTap = useCallback(() => {
    onTapZoneRef.current("middle", 2);
  }, []);
  const {
    onClick: handleMiddleTap,
    cancel: cancelMiddleTap,
    cancelPending,
  } = usePointerTap({
    onSingleTap: handleSingleTap,
    onDoubleTap: handleDoubleTap,
  });

  const sweepReset = () => {
    sessionRef.current = null;
    outcomeRef.current = null;
    swipeHandledRef.current = false;
  };

  const onPointerDown = (event: React.PointerEvent<Element>) => {
    // Stop a pending single middle tap from firing mid-gesture, but keep its
    // timestamp so an immediate second tap still counts as a double tap.
    cancelPending();
    sweepReset();
    if (event.button !== 0) return;
    sessionRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startedAt: performance.now(),
    };
  };

  const onPointerUp = (event: React.PointerEvent<Element>) => {
    const start = sessionRef.current;
    sessionRef.current = null;
    if (start === null || start.pointerId !== event.pointerId) {
      outcomeRef.current = null;
      return;
    }

    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const durationMs = performance.now() - start.startedAt;
    const distance = Math.hypot(dx, dy);
    const wasTap = distance < TAP_MAX_DISTANCE && durationMs < TAP_MAX_DURATION_MS;
    outcomeRef.current = { wasTap };
    if (!wasTap) {
      // A drag is never a tap; drop any pending middle action entirely.
      cancelMiddleTap();
    }

    if (!enabledRef.current) return;
    const turnDirection = resolveSwipe({
      dx,
      dy,
      durationMs,
      direction: directionRef.current,
      enabled: true,
    });
    if (turnDirection === null) return;
    outcomeRef.current = { wasTap: false };
    swipeHandledRef.current = true;
    cancelMiddleTap();
    onSwipeRef.current(turnDirection);
  };

  const onPointerCancel = () => {
    cancelMiddleTap();
    sweepReset();
  };

  const onClick = (event: React.MouseEvent<Element>) => {
    const outcome = outcomeRef.current;
    const swipeHandled = swipeHandledRef.current;
    outcomeRef.current = null;
    swipeHandledRef.current = false;

    if (swipeHandled) return;
    if (outcome !== null && !outcome.wasTap) return;

    const target = event.target;
    if (target instanceof Element && target.closest("button") !== null) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const zone = tapZone(event.clientX - rect.left, rect.width);
    if (zone === "middle") {
      handleMiddleTap();
      return;
    }
    onTapZoneRef.current(zone, event.detail);
  };

  return { onPointerDown, onPointerMove: noopPointerMove, onPointerUp, onPointerCancel, onClick };
}
