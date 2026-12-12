// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { PageDirection } from "../settings/types";

/** Minimum horizontal travel, in pixels, before a gesture counts as a swipe. */
const MIN_SWIPE_DISTANCE = 40;

/** Maximum gesture length, in milliseconds, before it stops counting as a swipe. */
const MAX_SWIPE_DURATION_MS = 600;

/** How much wider than tall a swipe must be so vertical scrolling wins instead. */
const MIN_HORIZONTAL_RATIO = 1.2;

/**
 * The subset of a pointer gesture the resolver needs. Kept plain so the module
 * stays free of browser globals.
 *
 * @example
 * ```ts
 * const input: SwipeInput = {
 *   dx: -120,
 *   dy: 6,
 *   durationMs: 240,
 *   direction: "rtl",
 *   enabled: true,
 * };
 * ```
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
  /** Whether the `swipeToTurnPages` setting is on. */
  enabled: boolean;
}

/**
 * Map a completed gesture to a page turn, or `null` when it is not a swipe.
 * Short, slow, mostly vertical and disabled gestures are ignored.
 *
 * @example
 * ```ts
 * resolveSwipe({ dx: -80, dy: 4, durationMs: 300, direction: "ltr", enabled: true }); // "next"
 * ```
 */
export function resolveSwipe(input: SwipeInput): "prev" | "next" | null {
  if (!input.enabled) return null;
  if (input.durationMs > MAX_SWIPE_DURATION_MS) return null;

  const horizontal = Math.abs(input.dx);
  if (horizontal < MIN_SWIPE_DISTANCE) return null;
  if (horizontal < MIN_HORIZONTAL_RATIO * Math.abs(input.dy)) return null;

  const leftwardIsNext =
    (input.direction === "ltr" && input.dx < 0) || (input.direction === "rtl" && input.dx > 0);
  return leftwardIsNext ? "next" : "prev";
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
