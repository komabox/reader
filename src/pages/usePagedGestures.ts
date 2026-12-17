// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { MouseEvent, PointerEvent, RefObject } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Spread } from "../layout/spreads";
import { dragPreview, resolveDragEnd, resolveSwipe, STILL_DRAG } from "../navigation/gestures";
import type { DragPreview } from "../navigation/gestures";
import { usePointerTap } from "../navigation/usePointerTap";
import type { PageDirection } from "../settings/types";

// Layout timing only matters in the browser; this avoids React's SSR warning.
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Duration of the snap-back transition; mirrored in `paged.css`. */
const SNAP_MS = 160;
/** Must match the slide duration in `paged.css`. */
const TURN_ANIMATION_MS = 240;

interface DragSession {
  width: number;
  dragging: boolean;
  preview: DragPreview | null;
  captured: boolean;
}

/** Options for {@link usePagedGestures}. */
export interface UsePagedGesturesOptions {
  spreads: Spread[];
  spreadIndex: number;
  direction: PageDirection;
  animateTurns: boolean;
  onSwipe: (dir: "prev" | "next") => void;
  onTapZone: (zone: "left" | "middle" | "right", detail: number) => void;
}

/** Stage ref, transition state, and pointer handlers returned by {@link usePagedGestures}. */
export interface PagedGestures {
  stageRef: RefObject<HTMLDivElement | null>;
  /** Index of the outgoing spread while a slide transition is in flight. */
  slideFrom: number | null;
  /** True while a live horizontal drag preview is active. */
  dragging: boolean;
  pointerHandlers: {
    onPointerDown: (event: PointerEvent<Element>) => void;
    onPointerMove: (event: PointerEvent<Element>) => void;
    onPointerUp: (event: PointerEvent<Element>) => void;
    onPointerCancel: (event: PointerEvent<Element>) => void;
    onClick: (event: MouseEvent<Element>) => void;
  };
}

/**
 * Own the entire paged gesture and transition lifecycle: finger-following drag
 * previews, edge resistance, snap-back, drag-to-slide handoff, adjacent turn
 * slide animations, non-animated swipes, edge taps, and middle double-tap.
 */
export function usePagedGestures({
  spreads,
  spreadIndex,
  direction,
  animateTurns,
  onSwipe,
  onTapZone,
}: UsePagedGesturesOptions): PagedGestures {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [slideFrom, setSlideFrom] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const previousSpreadsRef = useRef(spreads);
  const previousSpreadIndexRef = useRef(spreadIndex);
  const pendingStartRef = useRef(0);
  const pendingStartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef<DragSession | null>(null);

  const tap = usePointerTap({ onTapZone });

  // Animate only adjacent turns within an unchanged spread list. Jumps
  // (progress seek, chapter change, layout change) and measured regroupings
  // stay instant so the stage never slides across unseen or reordered spreads.
  useIsomorphicLayoutEffect(() => {
    const from = previousSpreadIndexRef.current;
    const sameSpreads = previousSpreadsRef.current === spreads;
    previousSpreadIndexRef.current = spreadIndex;
    previousSpreadsRef.current = spreads;
    const stage = stageRef.current;
    if (!animateTurns || !sameSpreads || Math.abs(spreadIndex - from) !== 1) {
      setSlideFrom(null);
      stage?.style.removeProperty("--kx-turn-start");
      return undefined;
    }

    const start = pendingStartRef.current;
    pendingStartRef.current = 0;
    setSlideFrom(from);
    stage?.style.setProperty("--kx-turn-start", String(start));
    const timer = setTimeout(() => {
      setSlideFrom(null);
      stage?.style.removeProperty("--kx-turn-start");
    }, TURN_ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [animateTurns, spreadIndex, spreads]);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) clearTimeout(snapTimerRef.current);
      if (pendingStartTimerRef.current !== null) clearTimeout(pendingStartTimerRef.current);
    };
  }, []);

  const clearDragStyle = (stage: HTMLDivElement) => {
    stage.removeAttribute("data-drag");
    stage.style.removeProperty("--kx-drag-current");
    stage.style.removeProperty("--kx-drag-neighbor");
    setDragging(false);
  };

  const applyDragPreview = (preview: DragPreview) => {
    const stage = stageRef.current;
    if (stage === null) return;
    if (preview.offset === 0) {
      clearDragStyle(stage);
      return;
    }
    stage.removeAttribute("data-snap");
    stage.dataset.drag = preview.target ?? "edge";
    stage.style.setProperty("--kx-drag-current", `${preview.offset}px`);
    if (preview.target === null) {
      stage.style.removeProperty("--kx-drag-neighbor");
    } else {
      stage.style.setProperty("--kx-drag-neighbor", `${preview.neighbor}px`);
    }
    setDragging(true);
  };

  const finishDrag = (preview: DragPreview, committed: "prev" | "next" | null) => {
    const stage = stageRef.current;
    if (stage === null) return;
    if (committed !== null) {
      pendingStartRef.current = preview.progress;
      // The paged index update commits synchronously; clear any stale handoff.
      if (pendingStartTimerRef.current !== null) clearTimeout(pendingStartTimerRef.current);
      pendingStartTimerRef.current = setTimeout(() => {
        pendingStartRef.current = 0;
        pendingStartTimerRef.current = null;
      }, 0);
    } else if (preview.offset !== 0) {
      stage.dataset.snap = "true";
      if (snapTimerRef.current !== null) clearTimeout(snapTimerRef.current);
      snapTimerRef.current = setTimeout(() => {
        stage.removeAttribute("data-snap");
        snapTimerRef.current = null;
      }, SNAP_MS);
    }
    clearDragStyle(stage);
  };

  const onPointerDown = (event: PointerEvent<Element>) => {
    if (event.button !== 0) return;
    const previous = sessionRef.current;
    if (previous?.dragging === true) {
      // Clean up any orphaned drag before starting a fresh pointer session.
      finishDrag(previous.preview ?? STILL_DRAG, null);
    }
    const start = tap.startPointer(event);
    if (start === null) {
      sessionRef.current = null;
      return;
    }
    sessionRef.current = {
      width: event.currentTarget.getBoundingClientRect().width,
      dragging: false,
      preview: null,
      captured: false,
    };
  };

  const onPointerMove = (event: PointerEvent<Element>) => {
    const session = sessionRef.current;
    if (session === null) return;
    const start = tap.activePointer();
    if (start === null || start.pointerId !== event.pointerId) return;
    if (!animateTurns) return;

    const preview = dragPreview({
      dx: event.clientX - start.x,
      dy: event.clientY - start.y,
      width: session.width,
      direction,
      canPrev: spreadIndex > 0,
      canNext: spreadIndex < spreads.length - 1,
    });
    if (!session.dragging && preview.offset === 0 && preview.target === null) return;
    if (!session.dragging) {
      session.dragging = true;
      const target = event.currentTarget;
      if (typeof target.setPointerCapture === "function") {
        target.setPointerCapture(event.pointerId);
        session.captured = true;
      }
    }
    session.preview = preview;
    applyDragPreview(preview);
  };

  const onPointerUp = (event: PointerEvent<Element>) => {
    const release = tap.endPointer(event);
    if (release === null) return;
    const target = event.currentTarget;
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session === null) return;
    if (session.captured && typeof target.releasePointerCapture === "function") {
      target.releasePointerCapture(event.pointerId);
    }

    const { dx, dy, durationMs } = release;
    const turnDir = animateTurns
      ? resolveDragEnd({
          dx,
          dy,
          durationMs,
          width: session.width,
          direction,
          canPrev: spreadIndex > 0,
          // Forward release on the last spread can still open the end card.
          canNext: true,
        })
      : resolveSwipe({ dx, dy, durationMs, direction });

    if (animateTurns) finishDrag(session.preview ?? STILL_DRAG, turnDir);
    if (session.dragging || turnDir !== null) tap.markHandled();
    if (turnDir !== null) onSwipe(turnDir);
  };

  const onPointerCancel = (event: PointerEvent<Element>) => {
    const pointer = tap.activePointer();
    const target = event.currentTarget;
    const session = sessionRef.current;
    if (
      session?.captured &&
      pointer !== null &&
      typeof target.releasePointerCapture === "function"
    ) {
      target.releasePointerCapture(pointer.pointerId);
    }
    if (session !== null && animateTurns) {
      finishDrag(session.preview ?? STILL_DRAG, null);
    }
    tap.cancelPointer();
    sessionRef.current = null;
  };

  return {
    stageRef,
    slideFrom,
    dragging,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClick: tap.onClick,
    },
  };
}
