// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { MouseEvent, PointerEvent } from "react";
import { useCallback, useRef } from "react";
import type { PageDirection } from "../settings/types";
import { usePointerTap } from "./pointer";
import { dragPreview, resolveDragEnd } from "./drag";
import type { DragPreview } from "./drag";
import { resolveSwipe, tapZone } from "./swipe";

/** Maximum pointer travel for a gesture to still count as a tap. */
const TAP_MAX_DISTANCE = 8;

/** Maximum gesture length for a tap; longer presses do not toggle. */
const TAP_MAX_DURATION_MS = 250;

interface PointerSession {
  pointerId: number;
  x: number;
  y: number;
  startedAt: number;
  width: number;
  dragging: boolean;
  preview: DragPreview | null;
}

interface GestureOutcome {
  wasTap: boolean;
}

const STILL_DRAG: DragPreview = { offset: 0, neighbor: 0, progress: 0, target: null };

/**
 * Optional live drag behaviour layered over the swipe handlers.
 *
 * @example
 * ```tsx
 * useSwipe({ ...gestures, drag: { canPreviewPrev, canPreviewNext, canTurnPrev, canTurnNext, onPreview, onEnd } });
 * ```
 */
export interface SwipeDragOptions {
  /** A previous spread exists to reveal while dragging. */
  canPreviewPrev: boolean;
  /** A next spread exists to reveal while dragging. */
  canPreviewNext: boolean;
  /** A previous turn is possible. */
  canTurnPrev: boolean;
  /** A forward turn is possible, including the end card. */
  canTurnNext: boolean;
  /** Called on every pointer move once a horizontal drag starts. */
  onPreview: (preview: DragPreview) => void;
  /** Called when the drag ends; `committed` is `null` when it snaps back. */
  onEnd: (preview: DragPreview, committed: "prev" | "next" | null) => void;
}

/**
 * Options for {@link useSwipe}.
 *
 * @example
 * ```tsx
 * const handlers = useSwipe({
 *   enabled: settings.mode !== "strip",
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
  /** Enables finger-following previews for paged layouts. */
  drag?: SwipeDragOptions | undefined;
}

/**
 * Pointer handlers for a paged stage. Tracks pointer down/move/up, previews
 * horizontal drags through {@link dragPreview}, resolves releases, maps taps
 * through {@link tapZone}, suppresses the browser's synthesized click after a
 * swipe, and defers middle-zone taps so a double tap can toggle the chrome
 * without also firing the single action.
 *
 * @example
 * ```tsx
 * <div {...useSwipe({ enabled, direction, onSwipe, onTapZone })} />
 * ```
 */
export interface SwipeHandlers {
  onPointerDown: (event: PointerEvent<Element>) => void;
  onPointerMove: (event: PointerEvent<Element>) => void;
  onPointerUp: (event: PointerEvent<Element>) => void;
  onPointerCancel: (event: PointerEvent<Element>) => void;
  onClick: (event: MouseEvent<Element>) => void;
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
  drag,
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
  const dragRef = useRef(drag);
  dragRef.current = drag;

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

  const onPointerDown = (event: PointerEvent<Element>) => {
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
      width: event.currentTarget.getBoundingClientRect().width,
      dragging: false,
      preview: null,
    };
  };

  const onPointerMove = (event: PointerEvent<Element>) => {
    const session = sessionRef.current;
    const options = dragRef.current;
    if (session === null || session.pointerId !== event.pointerId) return;
    if (!enabledRef.current || options === undefined) return;

    const preview = dragPreview({
      dx: event.clientX - session.x,
      dy: event.clientY - session.y,
      width: session.width,
      direction: directionRef.current,
      canPrev: options.canPreviewPrev,
      canNext: options.canPreviewNext,
    });
    if (!session.dragging && preview.offset === 0 && preview.target === null) return;
    session.dragging = true;
    session.preview = preview;
    options.onPreview(preview);
  };

  const onPointerUp = (event: PointerEvent<Element>) => {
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

    const options = dragRef.current;
    let turnDirection: "prev" | "next" | null = null;
    if (enabledRef.current) {
      turnDirection =
        options === undefined
          ? resolveSwipe({ dx, dy, durationMs, direction: directionRef.current })
          : resolveDragEnd({
              dx,
              dy,
              durationMs,
              width: start.width,
              direction: directionRef.current,
              canPrev: options.canTurnPrev,
              canNext: options.canTurnNext,
            });
    }

    if (options !== undefined) {
      options.onEnd(start.preview ?? STILL_DRAG, turnDirection);
    }
    if (start.dragging) {
      swipeHandledRef.current = true;
      cancelMiddleTap();
    }
    if (turnDirection === null) return;

    outcomeRef.current = { wasTap: false };
    swipeHandledRef.current = true;
    cancelMiddleTap();
    onSwipeRef.current(turnDirection);
  };

  const onPointerCancel = () => {
    const session = sessionRef.current;
    if (session !== null && dragRef.current !== undefined) {
      dragRef.current.onEnd(session.preview ?? STILL_DRAG, null);
    }
    cancelMiddleTap();
    sweepReset();
  };

  const onClick = (event: MouseEvent<Element>) => {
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

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onClick };
}
