// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { PageDirection } from "../settings/types";

/** Horizontal travel before a gesture previews a page turn. */
const MIN_DRAG = 8;
/** How much wider than tall a drag must be so vertical scrolling wins instead. */
const HORIZONTAL_RATIO = 1.2;
/** Fraction of the drag applied when there is no spread in that direction. */
const EDGE_RESISTANCE = 0.25;
/** Minimum release distance before a slow drag can commit. */
const MIN_COMMIT_DISTANCE = 24;
/** Fraction of the stage a slow drag must cross to commit. */
const COMMIT_RATIO = 0.2;
/** A faster release may commit after this many pixels. */
const FLING_DISTANCE = 40;
/** Release length, in milliseconds, that still counts as a fling. */
const FLING_DURATION_MS = 300;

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

const still: DragPreview = { offset: 0, neighbor: 0, progress: 0, target: null };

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
    return still;
  }

  const next = input.direction === "ltr" ? input.dx < 0 : input.dx > 0;
  const target = next ? "next" : "prev";
  const allowed = next ? input.canNext : input.canPrev;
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
 * resolveDragEnd({ dx: -200, dy: 4, durationMs: 500, width: 900, direction: "ltr" });
 * // "next"
 * ```
 */
export function resolveDragEnd(input: DragEndInput): "prev" | "next" | null {
  const horizontal = Math.abs(input.dx);
  if (horizontal < MIN_COMMIT_DISTANCE || horizontal < HORIZONTAL_RATIO * Math.abs(input.dy)) {
    return null;
  }

  const next = input.direction === "ltr" ? input.dx < 0 : input.dx > 0;
  if (next ? !input.canNext : !input.canPrev) return null;

  const ratio = input.width > 0 ? horizontal / input.width : 0;
  const fling = horizontal >= FLING_DISTANCE && input.durationMs <= FLING_DURATION_MS;
  return ratio >= COMMIT_RATIO || fling ? (next ? "next" : "prev") : null;
}
