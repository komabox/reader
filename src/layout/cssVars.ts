// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderSettings } from "../settings/types";

/**
 * Measurements available from the host or the rendered layout.
 *
 * @example
 * ```ts
 * const env: ReaderCssEnv = { pageAspect: 0.7, stripWidthPx: 640 };
 * ```
 */
export interface ReaderCssEnv {
  /** Measured strip width in pixels; overrides the percentage setting when given. */
  stripWidthPx?: number;
  /** Measured width / height of the first loaded page. */
  pageAspect?: number;
}

/**
 * A plain map of custom properties, ready to spread into a `style` prop.
 *
 * @example
 * ```ts
 * const style: ReaderCssVariables = { "--kx-gap": "0px" };
 * ```
 */
export type ReaderCssVariables = Record<`--kx-${string}`, string>;

/**
 * Map user settings and layout measurements onto the reader's CSS variables.
 * Pure and React-free so it can run on the server.
 *
 * @example
 * ```ts
 * readerCssVars({ ...settings, gap: 12 }, {});
 * // { "--kx-gap": "12px", "--kx-page-aspect": "2 / 3", ... }
 * ```
 */
export function readerCssVars(settings: ReaderSettings, env: ReaderCssEnv): ReaderCssVariables {
  return {
    "--kx-gap": `${settings.gap}px`,
    "--kx-strip-width":
      env.stripWidthPx === undefined ? `${settings.stripWidth}%` : `${env.stripWidthPx}px`,
    "--kx-page-aspect": env.pageAspect === undefined ? "2 / 3" : String(env.pageAspect),
    // Reserved for a future zoom feature: `zoom` is always 1 until it ships.
    "--kx-zoom": String(settings.zoom),
    // Runtime contract: the first loaded page replaces this with a pixel width.
    "--kx-natural-width": "0px",
    "--kx-bar-size": "44px",
    "--kx-chrome-size": "48px",
  };
}
