// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ChapterRef } from "../types";

/** Chapter panel sort direction. `"newest"` shows the highest chapter first. */
export type ChapterSort = "newest" | "oldest";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Return a new chapter list ordered by chapter number.
 *
 * Uses numeric-aware comparison so `"2"` sorts before `"10"` and decimal
 * numbers keep their value. Missing numbers sort last in both directions, and
 * equal numbers keep the host's order, so scanlator variants stay grouped.
 *
 * @example
 * ```ts
 * sortChapters([{ id: "c1", number: 1 }, { id: "c2", number: 2 }], "newest");
 * // [{ id: "c2", number: 2 }, { id: "c1", number: 1 }]
 * ```
 */
export function sortChapters(refs: readonly ChapterRef[], sort: ChapterSort): ChapterRef[] {
  const direction = sort === "newest" ? -1 : 1;
  return [...refs].sort((a, b) => {
    const aNumber = a.number;
    const bNumber = b.number;
    // A chapter without a number has no reliable position; keep it last.
    if (aNumber === undefined || bNumber === undefined) {
      if (aNumber === bNumber) return 0;
      return aNumber === undefined ? 1 : -1;
    }
    return direction * collator.compare(String(aNumber), String(bNumber));
  });
}
