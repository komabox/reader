// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { PageDirection } from "../settings/types";
import type { ReaderPage } from "../types";

/**
 * One spread in visual left-to-right order. RTL reverses the pages *inside* a
 * spread, never the spread order.
 *
 * @example
 * ```ts
 * const spread: Spread = { pages: [1, 0] };
 * ```
 */
export interface Spread {
  /** Page indices in visual order. */
  pages: number[];
}

/**
 * Intrinsic dimensions of a decoded page image.
 *
 * @example
 * ```ts
 * const size: PageSize = { width: 1600, height: 900 };
 * ```
 */
export interface PageSize {
  width: number;
  height: number;
}

/**
 * Input for {@link buildSpreads}.
 *
 * @example
 * ```ts
 * const options: BuildSpreadsOptions = {
 *   pageCount: 5,
 *   mode: "double",
 *   direction: "rtl",
 *   offsetDoublePage: false,
 *   landscapePages: new Set([3]),
 * };
 * ```
 */
export interface BuildSpreadsOptions {
  /** Number of pages in the chapter. */
  pageCount: number;
  /** Paged layout; strip mode does not build spreads. */
  mode: "single" | "double";
  /** Page progression direction. */
  direction: PageDirection;
  /** Render page 0 alone and start pairing at page 1 (D4). */
  offsetDoublePage: boolean;
  /** Reading-order indices of landscape pages (D5). */
  landscapePages?: ReadonlySet<number>;
}

/**
 * Group pages into spreads. Landscape pages always get their own spread and
 * break pairing on both sides; a lone trailing page also gets its own spread.
 *
 * @example
 * ```ts
 * buildSpreads({ pageCount: 3, mode: "double", direction: "ltr", offsetDoublePage: false });
 * // [{ pages: [0, 1] }, { pages: [2] }]
 * ```
 */
export function buildSpreads(o: BuildSpreadsOptions): Spread[] {
  const { pageCount, mode, direction, offsetDoublePage, landscapePages } = o;
  if (pageCount <= 0) return [];
  const isLandscape = (i: number) => landscapePages?.has(i) ?? false;

  let groups: number[][];
  if (mode === "single") {
    groups = Array.from({ length: pageCount }, (_, i) => [i]);
  } else {
    groups = [];
    let i = 0;
    if (offsetDoublePage) {
      groups.push([0]);
      i = 1;
    }
    while (i < pageCount) {
      if (isLandscape(i)) {
        groups.push([i]);
        i += 1;
        continue;
      }
      const next = i + 1;
      if (next < pageCount && !isLandscape(next)) {
        groups.push([i, next]);
        i += 2;
      } else {
        groups.push([i]);
        i += 1;
      }
    }
  }
  const ordered = direction === "rtl" ? groups.map((g) => [...g].reverse()) : groups;
  return ordered.map((pages) => ({ pages }));
}

/**
 * Index of the spread containing `page`, or `-1` when the page is absent.
 *
 * @example
 * ```ts
 * spreadIndexForPage([{ pages: [0, 1] }, { pages: [2] }], 2); // 1
 * ```
 */
export function spreadIndexForPage(spreads: Spread[], page: number): number {
  return spreads.findIndex((spread) => spread.pages.includes(page));
}

/**
 * First page of a spread in reading order (its lowest index), regardless of
 * visual order.
 *
 * @example
 * ```ts
 * readingPageForSpread({ pages: [3, 2] }); // 2
 * ```
 */
export function readingPageForSpread(spread: Spread): number {
  return Math.min(...spread.pages);
}

/**
 * Whether a page is landscape: explicit `landscape: true`, known intrinsic
 * dimensions with `width > height`, or measured decoded dimensions when
 * metadata is absent (D5).
 *
 * @example
 * ```ts
 * isLandscapePage({ index: 0, name: "001.jpg", width: 1600, height: 900 }); // true
 * ```
 */
export function isLandscapePage(page: ReaderPage, measured?: PageSize): boolean {
  if (page.landscape === true) return true;
  if (page.width !== undefined && page.height !== undefined) {
    return page.width > page.height;
  }
  return measured !== undefined && measured.width > measured.height;
}

/**
 * CSS width / height ratio for a page box, preferring known metadata over a
 * measured decoded size. Returns `undefined` when neither is available.
 *
 * @example
 * ```ts
 * pageAspectRatio({ index: 0, name: "001.jpg", width: 1600, height: 800 }); // "1600/800"
 * ```
 */
export function pageAspectRatio(page: ReaderPage, measured?: PageSize): string | undefined {
  if (page.width !== undefined && page.height !== undefined && page.width > 0 && page.height > 0) {
    return `${page.width}/${page.height}`;
  }
  if (measured !== undefined && measured.width > 0 && measured.height > 0) {
    return `${measured.width}/${measured.height}`;
  }
  return undefined;
}
