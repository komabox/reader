// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { PageDirection } from "../settings/types";

/** Horizontal travel before a gesture previews a page turn. */
const MIN_DRAG = 8;
/** How much wider than tall a gesture must be so vertical scrolling wins instead. */
const HORIZONTAL_RATIO = 1.2;
/** Fraction of the drag applied when there is no spread in that direction. */
const EDGE_RESISTANCE = 0.25;
/** Minimum release distance before a slow drag can commit. */
const MIN_COMMIT_DISTANCE = 24;
/** Fraction of the stage a slow drag must cross to commit. */
const COMMIT_RATIO = 0.2;
/** Distance threshold for a quick swipe or fling, in pixels. */
const FLING_DISTANCE = 40;
/** Release length, in milliseconds, that still counts as a drag fling. */
const FLING_DURATION_MS = 300;
/** Maximum gesture length, in milliseconds, for a non-animated swipe. */
const MAX_SWIPE_DURATION_MS = 600;
/** Maximum pointer travel for a gesture to still count as a tap. */
export const TAP_MAX_DISTANCE = 8;
/** Maximum gesture length for a tap; longer presses do not trigger taps. */
export const TAP_MAX_DURATION_MS = 250;
/** Window between two middle-third taps to toggle chrome. */
export const DOUBLE_TAP_WINDOW_MS = 280;

/** Whether a released pointer gesture qualifies as a tap. */
export function isTapGesture(input: { dx: number; dy: number; durationMs: number }): boolean {
  return (
    Math.hypot(input.dx, input.dy) < TAP_MAX_DISTANCE && input.durationMs < TAP_MAX_DURATION_MS
  );
}

function turnDirection(dx: number, direction: PageDirection): "prev" | "next" {
  const forward = direction === "ltr" ? dx < 0 : dx > 0;
  return forward ? "next" : "prev";
}

/**
 * The subset of a pointer gesture {@link resolveSwipe} needs. Kept plain so the
 * module stays free of browser globals.
 */
export interface SwipeInput {
  /** Horizontal travel in pixels; negative is leftward. */
  dx: number;
  /** Vertical travel in pixels. */
  dy: number;
  /** Time between pointer down and up, in milliseconds. */
  durationMs: number;
  /** Page progression direction used to invert the gesture. */
  direction: PageDirection;
}

/**
 * Map a completed non-animated gesture to a page turn, or `null` when it is
 * not a swipe. Short, slow and mostly vertical gestures are ignored.
 *
 * @example
 * ```ts
 * resolveSwipe({ dx: -80, dy: 4, durationMs: 300, direction: "ltr" }); // "next"
 * ```
 */
export function resolveSwipe(input: SwipeInput): "prev" | "next" | null {
  if (input.durationMs > MAX_SWIPE_DURATION_MS) return null;

  const horizontal = Math.abs(input.dx);
  if (horizontal < FLING_DISTANCE) return null;
  if (horizontal < HORIZONTAL_RATIO * Math.abs(input.dy)) return null;

  return turnDirection(input.dx, input.direction);
}

/**
 * Which third of the view a tap landed in. A zero (or negative) width yields
 * `"middle"` so a collapsed container never turns a page.
 *
 * @example
 * ```ts
 * tapZone(10, 900); // "left"
 * tapZone(450, 900); // "middle"
 * tapZone(890, 900); // "right"
 * ```
 */
export function tapZone(x: number, width: number): "left" | "middle" | "right" {
  if (width <= 0) return "middle";

  const third = width / 3;
  if (x < third) return "left";
  if (x >= third * 2) return "right";
  return "middle";
}

/**
 * The live position of a paged drag. Offsets are CSS pixels relative to the
 * current spread; `neighbor` is the adjacent spread's matching offset.
 */
export interface DragPreview {
  /** Translation of the current spread. */
  offset: number;
  /** Translation of the adjacent spread, or `0` when none is previewed. */
  neighbor: number;
  /** Fraction of the stage travelled, from `0` to `1`; hands off to the slide. */
  progress: number;
  /** Spread the drag is revealing, or `null` at an edge or for vertical motion. */
  target: "prev" | "next" | null;
}

export interface DragPreviewInput {
  /** Horizontal travel in pixels; negative is leftward. */
  dx: number;
  /** Vertical travel in pixels. */
  dy: number;
  /** Width of the stage in pixels. */
  width: number;
  /** Page progression direction used to invert the gesture. */
  direction: PageDirection;
  /** Whether a previous spread exists to preview. */
  canPrev: boolean;
  /** Whether a next spread exists to preview. */
  canNext: boolean;
}

export const STILL_DRAG: DragPreview = { offset: 0, neighbor: 0, progress: 0, target: null };

/**
 * Map pointer travel to a live page-turn preview. Short, vertical and
 * width-less gestures stay still; dragging past an edge applies resistance.
 *
 * @example
 * ```ts
 * dragPreview({ dx: -120, dy: 4, width: 900, direction: "ltr", canPrev: true, canNext: true });
 * // { offset: -120, neighbor: 780, progress: 0.133, target: "next" }
 * ```
 */
export function dragPreview(input: DragPreviewInput): DragPreview {
  const horizontal = Math.abs(input.dx);
  if (
    input.width <= 0 ||
    horizontal < MIN_DRAG ||
    horizontal < HORIZONTAL_RATIO * Math.abs(input.dy)
  ) {
    return STILL_DRAG;
  }

  const target = turnDirection(input.dx, input.direction);
  const allowed = target === "next" ? input.canNext : input.canPrev;
  if (!allowed) {
    const offset = input.dx * EDGE_RESISTANCE;
    return {
      offset,
      neighbor: 0,
      progress: Math.min(1, Math.abs(offset) / input.width),
      target: null,
    };
  }

  const offset = Math.max(-input.width, Math.min(input.width, input.dx));
  return {
    offset,
    neighbor: offset - Math.sign(offset) * input.width,
    progress: Math.abs(offset) / input.width,
    target,
  };
}

export interface DragEndInput {
  /** Horizontal travel in pixels; negative is leftward. */
  dx: number;
  /** Vertical travel in pixels. */
  dy: number;
  /** Time between pointer down and up, in milliseconds. */
  durationMs: number;
  /** Width of the stage in pixels. */
  width: number;
  /** Page progression direction used to invert the gesture. */
  direction: PageDirection;
  /** Whether a previous turn is possible. */
  canPrev: boolean;
  /** Whether a forward turn is possible (including the end card). */
  canNext: boolean;
}

/**
 * Decide whether releasing a drag should turn the page. A release commits when
 * it crosses a fifth of the stage or travels 40 px faster than 300 ms.
 *
 * @example
 * ```ts
 * resolveDragEnd({ dx: -200, dy: 4, durationMs: 500, width: 900, direction: "ltr", canPrev: true, canNext: true });
 * // "next"
 * ```
 */
export function resolveDragEnd(input: DragEndInput): "prev" | "next" | null {
  const horizontal = Math.abs(input.dx);
  if (horizontal < MIN_COMMIT_DISTANCE || horizontal < HORIZONTAL_RATIO * Math.abs(input.dy)) {
    return null;
  }

  const target = turnDirection(input.dx, input.direction);
  if (target === "next" ? !input.canNext : !input.canPrev) return null;

  const ratio = input.width > 0 ? horizontal / input.width : 0;
  const fling = horizontal >= FLING_DISTANCE && input.durationMs <= FLING_DURATION_MS;
  return ratio >= COMMIT_RATIO || fling ? target : null;
}
