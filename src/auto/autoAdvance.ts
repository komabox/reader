// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderSettings } from "../settings/types";

/**
 * Advance a continuous scroll offset by one animation frame.
 *
 * The offset moves at `speed` pixels per second for `dtMs` milliseconds and is
 * clamped to `[0, max]` so a slow frame can never overshoot the strip.
 *
 * @example
 * ```ts
 * advanceContinuous(0, 16, 120, 1000); // ≈ 1.92
 * advanceContinuous(990, 100, 120, 1000); // 1000, clamped
 * ```
 */
export function advanceContinuous(
  offset: number,
  dtMs: number,
  speed: number,
  max: number,
): number {
  const next = offset + (speed * dtMs) / 1000;
  return Math.min(Math.max(next, 0), Math.max(0, max));
}

/**
 * Size of a manual scroll step for the current scroll-step settings.
 *
 * @example
 * ```ts
 * stepSize(settings, { height: 800 }); // 640 when percent is 80
 * ```
 */
export function stepSize(settings: ReaderSettings, viewport: { height: number }): number {
  if (settings.scrollStep.unit === "pixels") return settings.scrollStep.pixels;
  return (viewport.height * settings.scrollStep.percent) / 100;
}

/**
 * Delay between discrete auto-scroll steps, in milliseconds.
 *
 * @example
 * ```ts
 * autoIntervalMs(settings); // 4000 when interval is 4 seconds
 * ```
 */
export function autoIntervalMs(settings: ReaderSettings): number {
  return settings.autoScroll.interval * 1000;
}

/**
 * Delay between automatic page turns in paged layouts, in milliseconds.
 *
 * @example
 * ```ts
 * pageTurnIntervalMs(settings); // 10000 when pageTurnInterval is 10 seconds
 * ```
 */
export function pageTurnIntervalMs(settings: ReaderSettings): number {
  return settings.autoScroll.pageTurnInterval * 1000;
}
