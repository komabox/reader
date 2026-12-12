// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { PageDirection } from "../settings/types";
import type { Spread } from "./spreads";

/**
 * One progress-bar segment mapped back to its spread and inclusive page range.
 *
 * @example
 * ```ts
 * const segment: ProgressSegment = { spreadIndex: 1, pageStart: 2, pageEnd: 3 };
 * ```
 */
export interface ProgressSegment {
  /** Index of the spread in reading order. */
  spreadIndex: number;
  /** First page index in the spread, inclusive and 0-based. */
  pageStart: number;
  /** Last page index in the spread, inclusive and 0-based. */
  pageEnd: number;
}

/**
 * Derive one progress segment per spread using reading-order page bounds.
 *
 * The Reader passes one synthetic single-page spread per page in strip mode, so
 * segments become page-sized there.
 *
 * @example
 * ```ts
 * buildProgressSegments([{ pages: [0, 1] }, { pages: [4] }]);
 * // [
 * //   { spreadIndex: 0, pageStart: 0, pageEnd: 1 },
 * //   { spreadIndex: 1, pageStart: 4, pageEnd: 4 },
 * // ]
 * ```
 */
export function buildProgressSegments(spreads: Spread[]): ProgressSegment[] {
  return spreads.map((spread, spreadIndex) => {
    const pages = spread.pages;
    return {
      spreadIndex,
      pageStart: Math.min(...pages),
      pageEnd: Math.max(...pages),
    };
  });
}

/**
 * Resolve the segment at a fraction of the track, mirroring horizontal RTL
 * tracks so the visual left edge maps to the last spread.
 *
 * @example
 * ```ts
 * segmentAtPoint(0.5, 5, "ltr", false); // 2
 * segmentAtPoint(0.1, 5, "rtl", true); // 4
 * ```
 */
export function segmentAtPoint(
  fraction: number,
  count: number,
  direction: PageDirection,
  mirrored: boolean,
): number {
  if (count <= 0) return 0;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const index = Math.min(count - 1, Math.floor(clamped * count));
  return direction === "rtl" && mirrored ? count - 1 - index : index;
}
